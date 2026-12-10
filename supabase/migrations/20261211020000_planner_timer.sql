-- Планёрка · таймер и помодоро: сколько времени человек провёл в задаче.
--
--  • Отрезок времени — строка planner_time_logs: задача, начало, конец (null — идёт сейчас),
--    вид ('timer' | 'pomodoro') и плановая длина в минутах (у помодоро — длина «помидора»).
--  • Время ставит только база (now()): клиент вызывает planner_timer_start / planner_timer_stop,
--    писать отрезки напрямую нельзя — только смотреть и удалять свои.
--  • Одновременно идёт один отрезок на человека: старт нового закрывает прежний.
--  • Отрезок не длиннее плановой длины (помодоро) и 16 часов (забытый таймер):
--    закрываем как least(now(), начало + длина). Забытый на ночь таймер не насчитает сутки.
--  • Задачу отметили сделанной — её идущий отрезок закрывается.
--  • Задачу удалили — её отрезки удаляются вместе с ней.
--  • Видит и меняет только владелец; клиенты, уволенные и аноним — нет (как вся Планёрка).
--  • Не больше 20 000 отрезков на человека: при старте сверх лимита удаляются самые старые закрытые.
--  • Стоп закрывает ровно тот отрезок, который видит человек (по id): устаревшая вкладка
--    или второе устройство не остановит таймер, запущенный в другом месте.

begin;
set local lock_timeout = '3s';

create table if not exists public.planner_time_logs (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  task_id     uuid not null references public.planner_tasks(id) on delete cascade,
  kind        text not null default 'timer' check (kind in ('timer','pomodoro')),
  planned_min integer check (planned_min is null or planned_min between 1 and 120),
  started_at  timestamptz not null default now(),
  ended_at    timestamptz,
  constraint planner_time_logs_order check (ended_at is null or ended_at >= started_at),
  constraint planner_time_logs_max check (ended_at is null or ended_at - started_at <= interval '16 hours')
);
create unique index if not exists planner_time_logs_running on public.planner_time_logs (owner_id) where ended_at is null;
create index if not exists planner_time_logs_owner on public.planner_time_logs (owner_id, started_at);
create index if not exists planner_time_logs_task on public.planner_time_logs (task_id);

alter table public.planner_time_logs enable row level security;
drop policy if exists planner_time_logs_own_read on public.planner_time_logs;
create policy planner_time_logs_own_read on public.planner_time_logs for select to authenticated
  using (owner_id = (select auth.uid()) and (select public.planner_can_use()));
drop policy if exists planner_time_logs_own_delete on public.planner_time_logs;
create policy planner_time_logs_own_delete on public.planner_time_logs for delete to authenticated
  using (owner_id = (select auth.uid()) and (select public.planner_can_use()));
revoke all on public.planner_time_logs from public, anon, authenticated;
grant select, delete on public.planner_time_logs to authenticated;

/* конец отрезка: сейчас (часы, а не начало транзакции: она могла ждать блокировку), но не дальше
   плановой длины и 16 часов и не раньше начала */
create or replace function public.planner_time_end(s timestamptz, planned integer)
 returns timestamptz
 language sql
 volatile
 set search_path to public, pg_temp
as $$ select greatest(s, least(clock_timestamp(), s + make_interval(mins => coalesce(planned, 960)), s + interval '16 hours')) $$;
revoke all on function public.planner_time_end(timestamptz, integer) from public, anon, authenticated;

create or replace function public.planner_timer_start(p_task uuid, p_kind text default 'timer', p_planned integer default null)
 returns public.planner_time_logs
 language plpgsql
 security definer
 set search_path to public, pg_temp
as $function$
declare v_uid uuid := auth.uid(); r public.planner_time_logs; v_done timestamptz;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if not public.planner_can_use() then raise exception 'planner_no_access'; end if;
  if p_kind is null or p_kind not in ('timer','pomodoro') then raise exception 'planner_bad_kind'; end if;
  if p_planned is not null and (p_planned < 1 or p_planned > 120) then raise exception 'planner_bad_length'; end if;
  if p_kind = 'pomodoro' and p_planned is null then raise exception 'planner_bad_length'; end if;
  /* задача — своя и не сделана; строку держим до конца, чтобы «сделано» с другого устройства не проскочило между проверкой и стартом */
  select t.completed_at into v_done from planner_tasks t where t.id = p_task and t.owner_id = v_uid for update;
  if not found then raise exception 'planner_task_not_yours'; end if;
  if v_done is not null then raise exception 'planner_task_done'; end if;
  perform pg_advisory_xact_lock(hashtextextended('planner_time:' || v_uid::text, 0));
  update planner_time_logs set ended_at = public.planner_time_end(started_at, planned_min)
   where owner_id = v_uid and ended_at is null;                                  -- один таймер на человека
  delete from planner_time_logs where id in (                                    -- лимит 20 000: уходят самые старые закрытые
    select id from planner_time_logs where owner_id = v_uid and ended_at is not null
     order by started_at offset 19999);
  insert into planner_time_logs (owner_id, task_id, kind, planned_min, started_at)
  values (v_uid, p_task, p_kind, p_planned, clock_timestamp()) returning * into r;   -- после блокировки, позже конца прежнего
  return r;
end;
$function$;
revoke all on function public.planner_timer_start(uuid, text, integer) from public, anon;
grant execute on function public.planner_timer_start(uuid, text, integer) to authenticated;

/* стоп ровно этого отрезка: уже закрыт (другим устройством) или чужой — null, ничего не трогаем */
create or replace function public.planner_timer_stop(p_id uuid)
 returns public.planner_time_logs
 language plpgsql
 security definer
 set search_path to public, pg_temp
as $function$
declare v_uid uuid := auth.uid(); r public.planner_time_logs;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if not public.planner_can_use() then raise exception 'planner_no_access'; end if;
  update planner_time_logs set ended_at = public.planner_time_end(started_at, planned_min)
   where id = p_id and owner_id = v_uid and ended_at is null returning * into r;
  return r;
end;
$function$;
revoke all on function public.planner_timer_stop(uuid) from public, anon;
grant execute on function public.planner_timer_stop(uuid) to authenticated;

/* задачу отметили сделанной — её таймер останавливается */
create or replace function public.planner_tasks_timer_stop()
 returns trigger
 language plpgsql
 security definer
 set search_path to public, pg_temp
as $function$
begin
  if old.completed_at is null and new.completed_at is not null then
    update planner_time_logs set ended_at = public.planner_time_end(started_at, planned_min)
     where task_id = new.id and owner_id = new.owner_id and ended_at is null;
  end if;
  return null;
end;
$function$;
revoke all on function public.planner_tasks_timer_stop() from public, anon, authenticated;
drop trigger if exists planner_tasks_timer_stop on public.planner_tasks;
create trigger planner_tasks_timer_stop after update of completed_at, column_id on public.planner_tasks
  for each row execute function public.planner_tasks_timer_stop();

commit;

-- Откат: supabase/rollback/20261211020000_planner_timer.down.sql
