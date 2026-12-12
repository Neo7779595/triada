-- Откат 20261212040000_planner_tg_stale.sql — только вручную: сводка снова без раздела «Застряли»
-- и не уходит, если кроме застрявших сказать нечего. Возвращает planner_tg_claim() из 20261211030000_planner_tg.sql.
-- Делать ДО отката 20261212030000_planner_col_time (иначе новая planner_tg_claim() падает без stale_days).
-- Функцию tg-planner откатывать не нужно: без поля stale она раздел не печатает.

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
begin
  if p_now is null then return; end if;
  loc := p_now at time zone 'Asia/Tashkent';
  today := loc::date;

  /* ——— утренняя сводка ——— */
  if extract(hour from loc) between 9 and 11 then
    for r in
      select p.id, p.tg_user_id, p.agency_id from public.profiles p
      where p.tg_user_id is not null and public.planner_tg_ok(p.id)
        and exists (select 1 from public.planner_tasks t
                    where t.owner_id = p.id and t.completed_at is null
                      and (t.due_date <= today or t.my_day = today))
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
                      and (t.due_date is null or t.due_date > today)));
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

drop function if exists public.planner_tg_stale_days(timestamptz, int, boolean, timestamptz);
