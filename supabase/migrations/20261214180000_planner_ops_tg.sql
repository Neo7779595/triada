-- Планёрка · операционка агентства, этап 6б: утренняя сводка в Telegram — и по новой модели.
--
-- Сводка собирается из задач, где человек ответственный (assignee_id или в assignees), как «План на сегодня»
-- в кабинете (opPlan): задачи проектов и дела агентства, кроме сделанных и задач закрытых и архивных проектов.
--   просрочено — срок раньше сегодняшнего (по Ташкенту);
--   сегодня     — срок сегодня;
--   «Мой день» — задача в плане на сегодня (planner_day_items), если её не назвали выше по сроку;
--   застряли    — лежит в колонке доски агентства не меньше её порога (planner_board_columns.stale_days) полных суток;
--                 в колонке — с последнего переноса в неё (planner_board_moves), иначе с создания задачи, но не раньше
--                 создания самой колонки (задачи раскладывает по колонкам первая настройка доски — это не перенос);
--                 колонка «готово» и колонка без порога не считаются; названное выше не повторяем.
-- У пункта задачи проекта — проект (имя), у дела агентства проекта нет.
-- Сводка не выносит больше, чем кабинет: задачу проекта — только если человек видит её по правилам RLS project_tasks
-- (право смотреть проекты/сроки/финансы и, при «только свои проекты», команда проекта). Сводку база собирает «от имени»
-- получателя (request.jwt.claim.sub на время сборки), правила — те же функции, что у RLS (их «я» — auth.uid()).
--
-- Пока новая Планёрка за флажком (?ops=1, до этапа 6г), у остальных — прежняя: её личные дела (planner_tasks) остаются
-- в сводке по прежним правилам, и «скоро срок» по ним — тоже (тело из 20261212040000_planner_tg_stale). Уберём вместе
-- с прежней Планёркой. «Скоро срок» по задачам проектов и делам агентства отсюда не идёт: сроки project_tasks
-- напоминает tg-cron (накануне, утром, за 2 часа, просрочено) — первому ответственному (assignee_id).
--
-- Кому и когда — как раньше (20261211030000_planner_tg): только по согласию владельца (planner_tg_ok),
-- 09:00–11:59 по Ташкенту, раз в день; пачками p_limit; отметка — deadline_reminders (planner_digest/morning/день).
-- Тот же вызов, те же права: planner_tg_claim(p_now, p_limit) — только service_role.
-- Выкладка: функция tg-planner понимает и старую, и новую выдачу (поле proj необязательное) — порядок не важен.
-- Откат: supabase/rollback/20261214180000_planner_ops_tg.down.sql.

-- сводка ищет задачи человека: ответственный или соисполнитель (без индекса — проход по всем задачам на каждого)
create index if not exists project_tasks_assignee_open on public.project_tasks (assignee_id) where status <> 'done';
create index if not exists project_tasks_assignees_gin on public.project_tasks using gin (assignees);

/* мои открытые задачи для сводки: ответственный — я, своё агентство, проект не закрыт и не в архиве — и только то,
   что я вижу в кабинете. Ответственным задачи проекта можно поставить и того, кто проект не видит (вне команды при
   «только свои проекты», без права смотреть проекты и сроки): сводка не должна выносить в Telegram больше, чем
   показывает кабинет. Правила чтения — как у RLS project_tasks (tasks_read, tasks_scope_restrict, tasks_agency_read),
   теми же функциями; расхождение ловит test_task_planner_tg.sql (сравнение с тем, что человек читает сам).
   Звать — только «от имени» p_user (planner_tg_claim ставит request.jwt.claim.sub); иначе пусто. */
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
            and ((select public.can_view('projects')) or (select public.can_view('deadlines')) or (select public.can_view('finance')))
            and ((select public.rls_scope_all()) or t.project_id = any((select public.rls_member_projects())::uuid[]))
          end)
$$;
revoke all on function public._planner_tg_mine(uuid, uuid) from public, anon, authenticated;

/* пункт сводки: как planner_tg_item + проект (необязательный, до 40 знаков) */
create or replace function public._planner_tg_item2(p_title text, p_due date, p_time text, p_proj text) returns jsonb
language sql immutable set search_path to public, pg_temp as $$
  select public.planner_tg_item(p_title, p_due, p_time)
         || case when nullif(btrim(p_proj), '') is null then '{}'::jsonb else jsonb_build_object('proj', left(btrim(p_proj), 40)) end
$$;
revoke all on function public._planner_tg_item2(text, date, text, text) from public, anon, authenticated;

create or replace function public.planner_tg_claim(p_now timestamptz default now(), p_limit int default 50) returns setof jsonb
language plpgsql security definer set search_path to public, pg_temp as $$
declare
  loc   timestamp;
  today date;
  cap   constant int := 8;                 -- пунктов в разделе сводки; остальное — числом
  lim   int := least(greatest(coalesce(p_limit, 50), 1), 500);
  r record;
  n int;
  sent int := 0;
  listed uuid[] := '{}';                   -- личные дела, названные в сводках этого запуска («скоро» по ним — следующим часом)
  was text := current_setting('request.jwt.claim.sub', true);   -- кто был «я» до сборки: вернём после
  was_role text := current_setting('request.jwt.claim.role', true);   -- и в какой роли (служба)
begin
  if p_now is null then return; end if;
  loc := p_now at time zone 'Asia/Tashkent';
  today := loc::date;

  /* ——— утренняя сводка ——— */
  if extract(hour from loc) between 9 and 11 then
    /* снимок задач одного получателя; таблица — явно во временной схеме, одна на вызов */
    drop table if exists pg_temp._pl_tg;
    create temp table pg_temp._pl_tg (id uuid, title text, due_date date, tm text, proj text, sec text, dpos double precision,
                                      created_at timestamptz, days int, col text, src int) on commit drop;   -- src: 0 — задачи, 1 — личные дела
    for r in
      select p.id, p.tg_user_id, p.agency_id from public.profiles p
      where p.tg_user_id is not null and p.agency_id is not null and public.planner_tg_ok(p.id)
        and not exists (select 1 from public.deadline_reminders d
                        where d.entity_type = 'planner_digest' and d.entity_id = p.id and d.milestone = 'morning' and d.due_key = today::text)
      order by p.id
    loop
      exit when sent >= lim;
      delete from pg_temp._pl_tg;
      /* новая модель — «от имени» получателя: правила чтения задач — его (см. _planner_tg_mine) */
      perform set_config('request.jwt.claim.sub', r.id::text, true);
      perform set_config('request.jwt.claim.role', 'authenticated', true);   -- и роль — сотрудника, не службы
      insert into pg_temp._pl_tg
      select m.id, m.title, m.due_date, case when m.due_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]' then left(m.due_time, 5) end, m.proj,
             case when m.due_date < today then 'overdue' when m.due_date = today then 'today'
                  when di.task_id is not null then 'myday' when st.days > 0 then 'stale' end,
             di.pos, m.created_at, st.days, c.name, 0
      from public._planner_tg_mine(r.id, r.agency_id) m
      left join public.planner_day_items di on di.user_id = r.id and di.task_id = m.id and di.day = today
      left join public.planner_board_columns c on c.id = m.col and c.agency_id = r.agency_id
      cross join lateral (select case when c.id is null or c.status = 'done' or c.stale_days is null then 0
                                      else public.planner_tg_stale_days(
                                             coalesce((select max(mv.at) from public.planner_board_moves mv where mv.task_id = m.id and mv.to_column = m.col),
                                                      greatest(m.created_at, c.created_at)),
                                             c.stale_days, false, p_now) end as days) st;
      perform set_config('request.jwt.claim.sub', coalesce(was, ''), true);
      perform set_config('request.jwt.claim.role', coalesce(was_role, ''), true);
      /* прежняя Планёрка (до 6г): личные дела владельца — по прежним правилам */
      insert into pg_temp._pl_tg
      select t.id, t.title, t.due_date, case when t.due_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]' then left(t.due_time, 5) end, null,
             case when t.due_date < today then 'overdue' when t.due_date = today then 'today'
                  when t.my_day = today then 'myday' when st.days > 0 then 'stale' end,
             t.my_day_pos, t.created_at, st.days, c.name, 1
      from public.planner_tasks t join public.planner_columns c on c.id = t.column_id and c.owner_id = t.owner_id
      cross join lateral (select public.planner_tg_stale_days(t.column_since, c.stale_days, c.is_done, p_now) as days) st
      where t.owner_id = r.id and t.completed_at is null;
      delete from pg_temp._pl_tg where sec is null;
      if not exists (select 1 from pg_temp._pl_tg) then continue; end if;

      insert into public.deadline_reminders (entity_type, entity_id, milestone, due_key)
      values ('planner_digest', r.id, 'morning', today::text) on conflict do nothing;
      get diagnostics n = row_count;
      if n = 0 then continue; end if;
      sent := sent + 1;
      listed := listed || array(select x.id from pg_temp._pl_tg x where x.sec = 'today' order by x.tm nulls last, x.title, x.id limit cap);

      /* порядок — как в «Плане на сегодня» (opPlan): срок, время (без времени — ниже), название */
      return next jsonb_build_object(
        'kind', 'digest', 'profile_id', r.id, 'chat_id', r.tg_user_id, 'agency_id', r.agency_id, 'day', today,
        'claim', jsonb_build_object('entity_type', 'planner_digest', 'entity_id', r.id, 'milestone', 'morning', 'due_key', today::text),
        'overdue', (select coalesce(jsonb_agg(public._planner_tg_item2(x.title, x.due_date, x.tm, x.proj) order by x.due_date, x.tm nulls last, x.title, x.id), '[]')
                    from (select * from pg_temp._pl_tg where sec = 'overdue' order by due_date, tm nulls last, title, id limit cap) x),
        'overdue_n', (select count(*) from pg_temp._pl_tg where sec = 'overdue'),
        'today', (select coalesce(jsonb_agg(public._planner_tg_item2(x.title, x.due_date, x.tm, x.proj) order by x.tm nulls last, x.title, x.id), '[]')
                  from (select * from pg_temp._pl_tg where sec = 'today' order by tm nulls last, title, id limit cap) x),
        'today_n', (select count(*) from pg_temp._pl_tg where sec = 'today'),
        -- «Мой день»: как расставил человек (у задач и у личных дел — свои шкалы: сначала задачи)
        'myday', (select coalesce(jsonb_agg(public._planner_tg_item2(x.title, x.due_date, x.tm, x.proj) order by x.src, x.dpos nulls last, x.title, x.id), '[]')
                  from (select * from pg_temp._pl_tg where sec = 'myday' order by src, dpos nulls last, title, id limit cap) x),
        'myday_n', (select count(*) from pg_temp._pl_tg where sec = 'myday'),
        -- застряли: дольше лежит — выше, затем название
        'stale', (select coalesce(jsonb_agg((public._planner_tg_item2(x.title, null, null, x.proj) - 'due' - 'time')
                                            || jsonb_build_object('col', left(x.col, 40), 'days', x.days)
                                            order by x.days desc, x.title, x.id), '[]')
                  from (select * from pg_temp._pl_tg where sec = 'stale' order by days desc, title, id limit cap) x),
        'stale_n', (select count(*) from pg_temp._pl_tg where sec = 'stale'));
    end loop;
    perform set_config('request.jwt.claim.sub', coalesce(was, ''), true);
    perform set_config('request.jwt.claim.role', coalesce(was_role, ''), true);
  end if;

  /* ——— скоро срок личного дела прежней Планёрки (до 6г): со временем, до срока не больше 2 часов ———
     (задачи проектов и дела агентства напоминает tg-cron) */
  for r in
    select t.id, t.owner_id, t.title, t.due_date, left(t.due_time, 5) as tm, p.tg_user_id as chat, p.agency_id as ag
    from public.planner_tasks t join public.profiles p on p.id = t.owner_id
    where t.completed_at is null and t.due_date between today and today + 1
      and t.due_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]'
      and (t.due_date + left(t.due_time, 5)::time) > loc
      and (t.due_date + left(t.due_time, 5)::time) <= loc + interval '2 hours'
      and p.tg_user_id is not null and public.planner_tg_ok(p.id)
      and not (t.id = any(listed))
      and not exists (select 1 from public.deadline_reminders d
                      where d.entity_type = 'planner_task' and d.entity_id = t.id and d.milestone = 'soon'
                        and d.due_key = t.due_date::text || 'T' || left(t.due_time, 5))
    order by t.owner_id, t.due_date, t.due_time, t.id
  loop
    exit when sent >= lim;
    insert into public.deadline_reminders (entity_type, entity_id, milestone, due_key)
    values ('planner_task', r.id, 'soon', r.due_date::text || 'T' || r.tm) on conflict do nothing;
    get diagnostics n = row_count;
    if n = 0 then continue; end if;
    sent := sent + 1;
    return next jsonb_build_object(
      'kind', 'soon', 'profile_id', r.owner_id, 'chat_id', r.chat, 'agency_id', r.ag, 'day', today,
      'claim', jsonb_build_object('entity_type', 'planner_task', 'entity_id', r.id, 'milestone', 'soon', 'due_key', r.due_date::text || 'T' || r.tm),
      'task', public.planner_tg_item(r.title, r.due_date, r.tm) || jsonb_build_object('tomorrow', r.due_date > today));
  end loop;
end $$;
revoke all on function public.planner_tg_claim(timestamptz, int) from public, anon, authenticated;
grant execute on function public.planner_tg_claim(timestamptz, int) to service_role;
