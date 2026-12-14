-- Планёрка — операционка, этап 4: время дел агентства считает база (docs/design/planner-ops.md, разделы 2.2, 5, 9).
--
-- Таймер дела агентства — как у задачи проекта: идёт только «В работе», накопленное — в time_spent, время на
-- утверждении — в review_spent. Но считает его база, по своим часам, и время с клиента не накрутить:
--   * запускает таймер только ответственный — и отрезок его (timer_by). Не ответственный (руководитель перенёс карточку
--     «В работу») таймер не запускает. Один таймер на человека: запустил другое дело — прежнее встаёт на паузу;
--   * запуск — timer_started = now(); присланное время не берём;
--   * остановка (пауза, смена статуса, «Готово», решение проверяющего) — отрезок прибавляется к time_spent и пишется в
--     журнал time_logs (kind 'work', задача, тот, кто запускал); через полночь по Ташкенту — по дням, как _logWork в
--     кабинете; один отрезок — не длиннее 16 часов (забытый на выходные таймер не даёт 60 ч), как в прежней Планёрке;
--   * time_spent и review_spent с клиента не меняются вовсе; review_started, пока дело на утверждении, — тоже;
--   * ушла из «В работе» — таймер останавливается сам; перенос дела в проект закрывает идущий отрезок, перенос задачи
--     проекта в дела агентства — время как было, таймер (если шёл) — заново, по часам базы;
--   * журнал: отрезки дел агентства (project_id пусто) пишет только база — с клиента их не записать, не поменять и не
--     прочесть (ограничивающее правило time_logs_ops_server_only). Чтение — с этапа 5, отдельной строкой в KPI.
-- Задачи проектов не трогаем: их таймер и журнал ведёт кабинет проекта, как раньше (часы — первому ответственному).
-- Повторный запуск безопасен.

begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

alter table public.project_tasks add column if not exists timer_by uuid;

-- отрезок работы в журнал, через полночь по Ташкенту — по дням
create or replace function public._planner_log_time(p_task uuid, p_member uuid, p_from timestamptz, p_to timestamptz) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare a timestamptz := p_from; b timestamptz; s int; acc int := 0; n int := 0;
begin
  if p_from is null or p_to is null or p_to <= p_from then return; end if;
  while a < p_to and n < 3 loop                                          -- отрезок не длиннее 16 ч: самое большее три дня
    b := least(p_to, ((date_trunc('day', a at time zone 'Asia/Tashkent') + interval '1 day') at time zone 'Asia/Tashkent'));
    s := floor(extract(epoch from (b - p_from)))::int - acc;             -- по нарастающей: сумма кусков = секундам отрезка, как в time_spent
    if s > 0 then
      insert into public.time_logs (project_id, task_id, member_id, kind, seconds, started_at) values (null, p_task, p_member, 'work', s, a);
      acc := acc + s;
    end if;
    a := b; n := n + 1;
  end loop;
end $$;
revoke all on function public._planner_log_time(uuid, uuid, timestamptz, timestamptz) from public, anon, authenticated;

create or replace function public._planner_uuid(x text) returns uuid language sql immutable as $$
  select case when x ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then x::uuid end $$;

-- один таймер на человека: прежние идущие дела uid — на паузу (каждое запишется своим отрезком через этот же триггер)
create or replace function public._planner_timer_solo(p_uid uuid, p_keep uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_uid is null then return; end if;
  perform pg_advisory_xact_lock(hashtextextended('planner_timer:' || p_uid::text, 0));   -- два запуска сразу — по очереди
  update public.project_tasks set timer_started = null
   where project_id is null and timer_by = p_uid and timer_started is not null and id is distinct from p_keep;
end $$;
revoke all on function public._planner_timer_solo(uuid, uuid) from public, anon, authenticated;

create or replace function public.project_tasks_time() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare t0 timestamptz := now(); uid uuid := auth.uid(); asg boolean; stop_at timestamptz;
begin
  if new.project_id is not null then
    -- дело перенесли в проект: время — как было у дела (присланное не берём), идущий отрезок закрываем как дело,
    -- дальше время ведёт проект
    if tg_op = 'UPDATE' and old.project_id is null then
      new.time_spent := coalesce(old.time_spent, 0); new.review_spent := coalesce(old.review_spent, 0);
      if old.timer_started is not null then
        stop_at := least(t0, old.timer_started + interval '16 hours');
        new.time_spent := new.time_spent + greatest(0, floor(extract(epoch from (stop_at - old.timer_started))))::int;
        perform public._planner_log_time(new.id, coalesce(old.timer_by, old.assignee_id, public._planner_uuid(old.assignees->>0)), old.timer_started, stop_at);
      end if;
      new.timer_started := null; new.timer_by := null;
    end if;
    return new;
  end if;
  asg := uid is not null and (new.assignee_id = uid or coalesce(new.assignees @> to_jsonb(uid::text), false));
  if tg_op = 'INSERT' then
    new.time_spent := 0; new.review_spent := 0;
    new.timer_started := case when new.timer_started is not null and new.status = 'active' and asg then t0 end;
    new.timer_by := case when new.timer_started is not null then uid end;
    new.review_started := case when new.status = 'review' then t0 end;
    if new.timer_by is not null then perform public._planner_timer_solo(new.timer_by, new.id); end if;
    return new;
  end if;
  if old.project_id is not null then                                        -- задачу проекта перенесли в дела агентства
    new.time_spent := coalesce(old.time_spent, 0); new.review_spent := coalesce(old.review_spent, 0);
    new.timer_started := case when new.status = 'active' and old.timer_started is not null then t0 end;
    new.timer_by := case when new.timer_started is not null then coalesce(old.assignee_id, public._planner_uuid(old.assignees->>0)) end;
    if new.timer_by is null then new.timer_started := null; end if;
    new.review_started := case when new.status = 'review' then t0 end;
    if new.timer_by is not null then perform public._planner_timer_solo(new.timer_by, new.id); end if;
    return new;
  end if;

  -- работа: вне «В работе» таймер не идёт; запускает только ответственный
  if new.status is distinct from 'active' then new.timer_started := null; end if;
  if new.timer_started is not null and old.timer_started is null and not asg then new.timer_started := null; end if;
  if new.timer_started is not null and old.timer_started is not null then new.timer_started := old.timer_started; end if;   -- идущий не перезапускаем
  if old.timer_started is not null and new.timer_started is null then
    stop_at := least(t0, old.timer_started + interval '16 hours');
    new.time_spent := coalesce(old.time_spent, 0) + greatest(0, floor(extract(epoch from (stop_at - old.timer_started))))::int;
    perform public._planner_log_time(new.id, coalesce(old.timer_by, old.assignee_id, public._planner_uuid(old.assignees->>0)), old.timer_started, stop_at);
    new.timer_by := null;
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
-- до триггера — привести в порядок идущие таймеры дел агентства, если они уже были (время с клиента не берём)
update public.project_tasks set timer_started = case when status = 'active' and timer_started is not null then now() end
 where project_id is null and timer_started is not null;
-- один таймер на человека — и на уровне базы (прежняя строка выходит из индекса раньше, чем пишется новая)
create unique index if not exists project_tasks_one_timer on public.project_tasks (timer_by)
  where project_id is null and timer_started is not null;
-- после project_tasks_stage_guard и до trg_task_completed (по алфавиту): статус по колонке уже выставлен
drop trigger if exists project_tasks_time on public.project_tasks;
create trigger project_tasks_time before insert or update on public.project_tasks
  for each row execute function public.project_tasks_time();

-- отрезки дел агентства в журнале — только от базы: клиенту ни записать, ни поменять, ни прочесть
do $$ begin
  if to_regclass('public.time_logs') is null then return; end if;
  execute 'drop policy if exists time_logs_ops_server_only on public.time_logs';
  execute 'create policy time_logs_ops_server_only on public.time_logs as restrictive for all to authenticated
           using (project_id is not null or (select public.is_super())) with check (project_id is not null or (select public.is_super()))';
end $$;

commit;
