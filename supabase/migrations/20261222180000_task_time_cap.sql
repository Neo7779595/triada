-- Трудозатраты задач проектов: один отрезок работы — не длиннее 16 часов (то же правило, что у дел агентства,
-- 20261214150000_planner_ops_time: «забытый на выходные таймер не даёт 60 ч»).
--
-- Было: у задачи проекта таймер запускается сам, когда задачу переносят в «В работе», и останавливается, когда
-- уносят. Всё время в статусе — ночи, выходные, недели — ложилось в time_spent и в журнал time_logs как работа.
-- На 22.12.2026 у 22 задач было 1 834 ч «работы», из них 1 813 ч — у 13 задач с отрезками длиннее 16 ч.
-- Эти часы читают «Циклы» (трудозатраты), «Финансы» (часы проекта, выручка и прибыль на час), KPI, карточка проекта.
--
-- Что делает миграция.
--  1. Прошлое. Кабинет режет отрезок в полночь на две строки журнала, поэтому строки склеиваются обратно в отрезки:
--     та же задача, тот же человек, следующая строка начинается там, где кончилась предыдущая (±1 с). Отрезок длиннее
--     16 ч урезается: строки по порядку получают время, пока сумма не дойдёт до 16 ч, остальное — 0.
--     У задачи из time_spent вычитается ровно срезанное. Часы, которых нет в журнале (набежали до журнала, не дошли
--     из-за сбоя, перенесены из дел агентства), остаются как были. Всё — под блокировкой таблиц, одной командой.
--  2. Дальше — правило держит база, а не только кабинет:
--     * строка журнала работы задачи проекта — не больше 16 ч вместе с примыкающей к ней строкой того же отрезка;
--     * старт и перезапуск таймера задачи проекта — по часам базы (как у помидора): «шёл 16 ч» не подделать,
--       а спешащие часы устройства не съедают время;
--     * у задачи проекта время прибавляется только при остановке таймера и не больше, чем он шёл (и не больше 16 ч
--       или плана помидора); пока таймер стоит или идёт, кабинет время не прибавляет — вкладка со старым кодом
--       не вернёт раздутые часы в time_spent;
--     * отрезок в журнал пишется только на задачу этого же проекта, только на себя, на исполнителя задачи или «без
--       человека» (у задачи нет исполнителя — часы не приписываем тому, кто нажал паузу)
--       и один раз (повтор той же строки двумя вкладками — отказ; прошлые повторы обнулены).
--   Служебные правки (ключ службы, SQL-редактор) — как прислали.
-- Применять одной транзакцией (apply_migration так и делает).
-- Прежние значения — в _bak_task_time_20261222 (kind 'log' / 'task', id, val — до, after — после).
-- Вернуть, не затирая работу после миграции (одной транзакцией, триггер журнала на время отключить — иначе урежет снова):
--   begin;
--   alter table public.time_logs disable trigger time_logs_work_cap;
--   drop index if exists public.time_logs_work_once;
--   update time_logs l set seconds = l.seconds + (b.val - b.after) from _bak_task_time_20261222 b where b.kind = 'log' and b.id = l.id;
--   update project_tasks t set time_spent = t.time_spent + (b.val - b.after) from _bak_task_time_20261222 b where b.kind = 'task' and b.id = t.id;
--   alter table public.time_logs enable trigger time_logs_work_cap;
--   commit;
-- Дела агентства (project_id пусто) не трогаем: их время уже считает база по этому правилу.
-- Повторный запуск безопасен: урезать второй раз нечего, резерв не перезаписывается.

create table if not exists public._bak_task_time_20261222 (kind text not null, id uuid not null, val integer, after integer, primary key (kind, id));
alter table public._bak_task_time_20261222 add column if not exists after integer;
alter table public._bak_task_time_20261222 enable row level security;   -- политик нет: читает только сервис
revoke all on public._bak_task_time_20261222 from public, anon, authenticated;

do $$
begin
  perform set_config('lock_timeout', '5s', true);
  lock table public.time_logs, public.project_tasks in share row exclusive mode;
  drop table if exists pg_temp._ttc_rows;   -- второй запуск в той же транзакции
  drop table if exists pg_temp._ttc_dup;

  -- повторы: та же задача, тот же человек, то же начало (пауза из двух вкладок) — лишние строки обнуляем.
  -- time_spent не трогаем: вторая правка времени задачи тогда же отклонялась или повторяла первую.
  create temp table _ttc_dup on commit drop as
  select id, seconds from (select l.id, l.seconds, row_number() over (partition by l.task_id, l.member_id, l.started_at order by l.id) rn
                             from public.time_logs l
                            where l.kind = 'work' and l.project_id is not null and l.task_id is not null
                              and l.started_at is not null and l.member_id is not null and l.seconds > 0) x
   where rn > 1;
  insert into public._bak_task_time_20261222 (kind, id, val, after) select 'log', id, seconds, 0 from _ttc_dup on conflict do nothing;
  update public.time_logs l set seconds = 0 from _ttc_dup d where d.id = l.id;

  create temp table _ttc_rows on commit drop as
  with r as (
    select l.id, l.task_id, l.member_id, l.seconds, l.started_at,
           lag(l.started_at + make_interval(secs => l.seconds)) over w as prev_end
      from public.time_logs l
     where l.kind = 'work' and l.project_id is not null and l.task_id is not null and l.seconds > 0
    window w as (partition by l.task_id, l.member_id order by l.started_at nulls last, l.id)
  ), g as (
    select r.*, sum(case when r.started_at is null or r.prev_end is null
                          or abs(extract(epoch from (r.started_at - r.prev_end))) > 1 then 1 else 0 end)
                over (partition by r.task_id, r.member_id order by r.started_at nulls last, r.id) as run_no
      from r
  ), c as (
    select g.*, coalesce(sum(g.seconds) over (partition by g.task_id, g.member_id, g.run_no order by g.started_at nulls last, g.id
                                              rows between unbounded preceding and 1 preceding), 0) as before
      from g
  )
  select id, task_id, seconds as val, greatest(0, least(seconds, 57600 - before))::int as after
    from c where seconds > greatest(0, least(seconds, 57600 - before));

  insert into public._bak_task_time_20261222 (kind, id, val, after)
    select 'log', id, val, after from _ttc_rows
  on conflict do nothing;

  insert into public._bak_task_time_20261222 (kind, id, val, after)
    select 'task', t.id, t.time_spent, greatest(0, coalesce(t.time_spent, 0) - x.cut)
      from public.project_tasks t
      join (select task_id, sum(val - after) cut from _ttc_rows group by task_id) x on x.task_id = t.id
     where t.project_id is not null
  on conflict do nothing;

  update public.time_logs l set seconds = r.after from _ttc_rows r where r.id = l.id;

  update public.project_tasks t set time_spent = greatest(0, coalesce(t.time_spent, 0) - x.cut)
    from (select task_id, sum(val - after) cut from _ttc_rows group by task_id) x
   where x.task_id = t.id and t.project_id is not null;
end $$;

-- ── дальше правило держит база ──

-- строка журнала работы задачи проекта: не больше 16 ч вместе с примыкающими строками того же отрезка (полночь режет его надвое)
create or replace function public.time_logs_work_cap() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare prev int;
begin
  if new.kind is distinct from 'work' or new.project_id is null then return new; end if;
  new.seconds := greatest(0, least(coalesce(new.seconds, 0), 57600));
  if new.started_at is not null and new.task_id is not null then
    select coalesce(sum(l.seconds), 0) into prev from public.time_logs l
     where l.kind = 'work' and l.task_id = new.task_id and l.project_id = new.project_id and l.member_id is not distinct from new.member_id
       and l.id is distinct from new.id and l.started_at is not null
       and abs(extract(epoch from (l.started_at + make_interval(secs => l.seconds) - new.started_at))) <= 1;
    new.seconds := greatest(0, least(new.seconds, 57600 - prev));
  end if;
  return new;
end $$;
revoke all on function public.time_logs_work_cap() from public, anon, authenticated;
drop trigger if exists time_logs_work_cap on public.time_logs;
create trigger time_logs_work_cap before insert or update of seconds, started_at on public.time_logs
  for each row execute function public.time_logs_work_cap();
-- одна и та же строка работы — один раз (пауза из двух вкладок писала отрезок дважды, «Циклы» удваивали время)
create unique index if not exists time_logs_work_once on public.time_logs (task_id, member_id, started_at)
  where kind = 'work' and project_id is not null and task_id is not null and seconds > 0;

-- время задачи проекта: старт таймера — по часам базы; прибавляется только при остановке и не больше, чем шёл
-- (≤ 16 ч или план помидора). После project_tasks_time по алфавиту: помидор он уже посчитал сам, здесь сходится с ним.
-- Служебные правки (ключ службы, SQL-редактор) — как прислали: тот же признак, что в agencies_owner_guard.
create or replace function public.project_tasks_time_cap() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare
  jwt_role text := coalesce(nullif(current_setting('request.jwt.claim.role', true), ''),
                            (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role'), '');
  stopped boolean := false; lim int;
begin
  if new.project_id is null then return new; end if;
  if jwt_role = 'service_role' or (jwt_role = '' and session_user in ('postgres', 'supabase_admin', 'service_role')) then return new; end if;
  if tg_op = 'UPDATE' then stopped := old.timer_started is not null and new.timer_started is distinct from old.timer_started; end if;
  if new.timer_started is not null and (tg_op = 'INSERT' or new.timer_started is distinct from old.timer_started) then
    new.timer_started := now();                                           -- запуск и перезапуск — по часам базы
  end if;
  if tg_op = 'INSERT' or old.project_id is null then return new; end if;
  if coalesce(new.time_spent, 0) <= coalesce(old.time_spent, 0) then return new; end if;
  if stopped then
    lim := coalesce(old.time_spent, 0) + least(greatest(0, ceil(extract(epoch from (clock_timestamp() - old.timer_started))))::int,
                                               coalesce(old.timer_plan_sec, 57600));
    if new.time_spent > lim then new.time_spent := lim; end if;
  else
    new.time_spent := old.time_spent;                                     -- таймер не останавливали — время не растёт
  end if;
  return new;
end $$;
drop trigger if exists project_tasks_time_cap on public.project_tasks;
create trigger project_tasks_time_cap before insert or update on public.project_tasks
  for each row execute function public.project_tasks_time_cap();

-- отрезок в журнал — только на задачу этого же проекта и на себя, на исполнителя задачи или без человека
do $$ begin
  execute 'drop policy if exists time_logs_task_member on public.time_logs';
  execute 'create policy time_logs_task_member on public.time_logs as restrictive for insert to authenticated
    with check (task_id is null or exists (select 1 from public.project_tasks t
      where t.id = time_logs.task_id and t.project_id is not distinct from time_logs.project_id
        and (time_logs.member_id is null or time_logs.member_id = (select auth.uid()) or t.assignee_id = time_logs.member_id
             or coalesce(t.assignees @> to_jsonb(time_logs.member_id::text), false))))';
end $$;
