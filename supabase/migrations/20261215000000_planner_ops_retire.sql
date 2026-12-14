-- Этап 6г (docs/design/planner-ops.md): новая Планёрка — у всех, личная Планёрка сотрудника убрана из кабинета.
--   1. Утренняя сводка (planner_tg_claim) — только задачи, где человек ответственный (проекты и дела агентства,
--      «от имени» получателя, как с 20261214180000_planner_ops_tg); личных дел и «скоро срок» по ним больше нет
--      (сроки задач напоминает tg-cron). Вызов и права те же: только service_role.
--   2. Данные личной Планёрки удаляются — так решил владелец (личные дела, колонки, сферы, отрезки времени и отметки
--      «скоро срок» по ним). Восстановить их после этого нельзя: откат возвращает только функции и права.
--   3. Писать в прежние таблицы и звать их функции из кабинета больше нельзя: вкладка, открытая до выкладки, не создаст
--      новых личных дел. Таблицы и функции остаются пустыми — их можно убрать отдельной уборкой.
-- Выкладка: слияние кабинета → сразу эта миграция → tg-planner (подпись сводки). Перед ней — выгрузка личных данных.
-- Повторный запуск безопасен: create or replace, truncate, revoke.
begin;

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
  was text := current_setting('request.jwt.claim.sub', true);   -- кто был «я» до сборки: вернём после
  was_role text := current_setting('request.jwt.claim.role', true);   -- и в какой роли (служба)
  was_claims text := current_setting('request.jwt.claims', true);    -- и полные claims: правило может читать и их
begin
  if p_now is null then return; end if;
  loc := p_now at time zone 'Asia/Tashkent';
  today := loc::date;

  /* ——— утренняя сводка ——— */
  if extract(hour from loc) between 9 and 11 then
    /* снимок задач одного получателя; таблица — явно во временной схеме, одна на вызов */
    drop table if exists pg_temp._pl_tg;
    create temp table pg_temp._pl_tg (id uuid, title text, due_date date, tm text, proj text, sec text, dpos double precision,
                                      created_at timestamptz, days int, col text) on commit drop;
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
      perform set_config('request.jwt.claims', jsonb_build_object('sub', r.id, 'role', 'authenticated')::text, true);
      insert into pg_temp._pl_tg
      select m.id, m.title, m.due_date, case when m.due_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]' then left(m.due_time, 5) end, m.proj,
             case when m.due_date < today then 'overdue' when m.due_date = today then 'today'
                  when di.task_id is not null then 'myday' when st.days > 0 then 'stale' end,
             di.pos, m.created_at, st.days, c.name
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
      perform set_config('request.jwt.claims', coalesce(was_claims, ''), true);
      delete from pg_temp._pl_tg where sec is null;
      if not exists (select 1 from pg_temp._pl_tg) then continue; end if;

      insert into public.deadline_reminders (entity_type, entity_id, milestone, due_key)
      values ('planner_digest', r.id, 'morning', today::text) on conflict do nothing;
      get diagnostics n = row_count;
      if n = 0 then continue; end if;
      sent := sent + 1;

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
        -- «Мой день»: как расставил человек
        'myday', (select coalesce(jsonb_agg(public._planner_tg_item2(x.title, x.due_date, x.tm, x.proj) order by x.dpos nulls last, x.title, x.id), '[]')
                  from (select * from pg_temp._pl_tg where sec = 'myday' order by dpos nulls last, title, id limit cap) x),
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
    perform set_config('request.jwt.claims', coalesce(was_claims, ''), true);
  end if;

end $$;
revoke all on function public.planner_tg_claim(timestamptz, int) from public, anon, authenticated;
grant execute on function public.planner_tg_claim(timestamptz, int) to service_role;

delete from public.deadline_reminders where entity_type = 'planner_task';
-- truncate, а не delete: строчный триггер planner_columns_guard не даёт удалить «Входящие» живого человека (planner_inbox_fixed);
-- журнал переносов личных дел (planner_task_moves) — тоже их данные
truncate public.planner_time_logs, public.planner_task_moves, public.planner_tasks, public.planner_columns, public.planner_categories;

revoke insert, update, delete on public.planner_tasks, public.planner_columns, public.planner_categories, public.planner_time_logs, public.planner_task_moves from authenticated;
revoke execute on function public.planner_bootstrap(text), public.planner_categories_reorder(uuid[]), public.planner_column_delete(uuid, uuid),
  public.planner_columns_reorder(uuid[]), public.planner_timer_start(uuid, text, integer), public.planner_timer_stop(uuid) from authenticated;

commit;

-- Откат: supabase/rollback/20261215000000_planner_ops_retire.down.sql
