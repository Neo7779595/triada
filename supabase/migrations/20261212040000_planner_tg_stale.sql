-- Планёрка · Telegram: раздел «Застряли» в утренней сводке.
--
-- Застряла — не сделана, колонка не «готово», у колонки задан порог planner_columns.stale_days
-- и задача лежит в ней не меньше стольких полных суток (planner_tasks.column_since ставит база при переносе) —
-- те же правила, что у метки «N дн. здесь» в кабинете (миграция 20261212030000_planner_col_time): planner_tg_stale_days().
-- В «Застряли» не повторяем то, что сводка уже назвала: срок сегодня или раньше, «Мой день» на сегодня.
-- Сводка теперь уходит и тогда, когда кроме застрявших сказать нечего. Кому и когда — как раньше
-- (20261211030000_planner_tg): только по согласию владельца, 09:00–11:59 по Ташкенту, раз в день.
-- Меняется только planner_tg_claim(): тот же вызов, те же права (только service_role).
--
-- Порядок выкладки: СНАЧАЛА новая функция tg-planner (card.mjs умеет раздел «Застряли»), ПОТОМ эта миграция.
-- Наоборот — сводку из одних застрявших старый card.mjs не напечатает, и в тот день она пропадёт.
-- Откат: сначала supabase/rollback/20261212040000_planner_tg_stale.down.sql, и только потом откат
-- 20261212030000_planner_col_time — иначе planner_tg_claim() будет падать на отсутствующем stale_days.

/* сколько полных суток задача застряла (0 — не застряла): колонка «готово» и колонка без порога не считаются */
create or replace function public.planner_tg_stale_days(p_since timestamptz, p_stale int, p_done boolean, p_now timestamptz) returns int
language sql immutable set search_path to public, pg_temp as $$
  select case when coalesce(p_done, true) or p_stale is null or p_stale not between 1 and 365 or p_since is null or p_now is null then 0
              else (select case when d >= p_stale then d else 0 end from (select floor(extract(epoch from (p_now - p_since)) / 86400)::int as d) q) end
$$;
revoke all on function public.planner_tg_stale_days(timestamptz, int, boolean, timestamptz) from public, anon, authenticated;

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
  listed uuid[] := '{}';                   -- названы в сводках этого запуска
  st jsonb; st_n int;                      -- «Застряли» текущей сводки
begin
  if p_now is null then return; end if;
  loc := p_now at time zone 'Asia/Tashkent';
  today := loc::date;

  /* ——— утренняя сводка ——— */
  if extract(hour from loc) between 9 and 11 then
    for r in
      select p.id, p.tg_user_id, p.agency_id from public.profiles p
      where p.tg_user_id is not null and public.planner_tg_ok(p.id)
        and (exists (select 1 from public.planner_tasks t
                     where t.owner_id = p.id and t.completed_at is null
                       and (t.due_date <= today or t.my_day = today))
             -- или есть застрявшая (если она же со сроком или в «Мой день» — сводка уйдёт по первому условию)
             or exists (select 1 from public.planner_tasks t join public.planner_columns c on c.id = t.column_id and c.owner_id = t.owner_id
                        where t.owner_id = p.id and t.completed_at is null
                          and public.planner_tg_stale_days(t.column_since, c.stale_days, c.is_done, p_now) > 0))
        and not exists (select 1 from public.deadline_reminders d
                        where d.entity_type = 'planner_digest' and d.entity_id = p.id and d.milestone = 'morning' and d.due_key = today::text)
      order by p.id
    loop
      exit when sent >= lim;
      insert into public.deadline_reminders (entity_type, entity_id, milestone, due_key)
      values ('planner_digest', r.id, 'morning', today::text) on conflict do nothing;
      get diagnostics n = row_count;
      if n = 0 then continue; end if;
      sent := sent + 1;
      /* «Застряли» без того, что сводка уже назвала (срок сегодня или раньше, «Мой день» на сегодня);
         порядок — как в «Моём дне» кабинета: дольше лежит выше, затем место в колонке и время создания */
      select coalesce(jsonb_agg(x.item order by x.days desc, x.pos, x.created_at, x.id) filter (where x.rn <= cap), '[]'), count(*)
        into st, st_n
        from (select (public.planner_tg_item(t.title, null, null) - 'due' - 'time') || jsonb_build_object('col', left(c.name, 40), 'days', d.days) as item,
                     d.days, t.pos, t.created_at, t.id, row_number() over (order by d.days desc, t.pos, t.created_at, t.id) as rn
              from public.planner_tasks t join public.planner_columns c on c.id = t.column_id and c.owner_id = t.owner_id
              cross join lateral (select public.planner_tg_stale_days(t.column_since, c.stale_days, c.is_done, p_now) as days) d
              where t.owner_id = r.id and t.completed_at is null and d.days > 0
                and (t.due_date is null or t.due_date > today) and t.my_day is distinct from today) x;
      listed := listed || array(select t.id from public.planner_tasks t where t.owner_id = r.id and t.completed_at is null and t.due_date = today
                                order by t.due_time nulls last, t.pos, t.id limit cap);
      return next jsonb_build_object(
        'kind', 'digest', 'profile_id', r.id, 'chat_id', r.tg_user_id, 'agency_id', r.agency_id, 'day', today,
        'claim', jsonb_build_object('entity_type', 'planner_digest', 'entity_id', r.id, 'milestone', 'morning', 'due_key', today::text),
        'overdue', (select coalesce(jsonb_agg(public.planner_tg_item(x.title, x.due_date, x.due_time) order by x.due_date, x.due_time nulls last, x.id), '[]')
                    from (select * from public.planner_tasks t where t.owner_id = r.id and t.completed_at is null and t.due_date < today
                          order by t.due_date, t.due_time nulls last, t.id limit cap) x),
        'overdue_n', (select count(*) from public.planner_tasks t where t.owner_id = r.id and t.completed_at is null and t.due_date < today),
        'today', (select coalesce(jsonb_agg(public.planner_tg_item(x.title, x.due_date, x.due_time) order by x.due_time nulls last, x.pos, x.id), '[]')
                  from (select * from public.planner_tasks t where t.owner_id = r.id and t.completed_at is null and t.due_date = today
                        order by t.due_time nulls last, t.pos, t.id limit cap) x),
        'today_n', (select count(*) from public.planner_tasks t where t.owner_id = r.id and t.completed_at is null and t.due_date = today),
        -- «Мой день» без того, что уже названо выше по сроку
        'myday', (select coalesce(jsonb_agg(public.planner_tg_item(x.title, x.due_date, x.due_time) order by x.my_day_pos nulls last, x.id), '[]')
                  from (select * from public.planner_tasks t where t.owner_id = r.id and t.completed_at is null and t.my_day = today
                          and (t.due_date is null or t.due_date > today)
                        order by t.my_day_pos nulls last, t.id limit cap) x),
        'myday_n', (select count(*) from public.planner_tasks t where t.owner_id = r.id and t.completed_at is null and t.my_day = today
                      and (t.due_date is null or t.due_date > today)),
        'stale', st, 'stale_n', st_n);
    end loop;
  end if;

  /* ——— скоро срок: со временем, до срока не больше 2 часов (сегодня или сразу после полуночи) ——— */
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
