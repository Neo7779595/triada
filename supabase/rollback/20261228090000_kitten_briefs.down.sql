-- Откат сводок Нусайбы: прежняя утренняя сводка возвращается тем, кто её включал (согласия planner_tg_optin не трогаем).
-- Настройки и вышедшие сводки удаляются. Сначала выполните это, потом верните прежнюю функцию tg-planner
-- (новая без этих таблиц работает, а прежняя сводок Нусайбы не знает). Не с 09:00 до 12:00: утренняя сводка придёт второй раз.
begin;
do $$ declare j bigint; begin
  if to_regclass('cron.job') is null then return; end if;
  if exists (select 1 from cron.job where jobname = 'kitten-briefs') then perform cron.unschedule('kitten-briefs'); end if;
  select jobid into j from cron.job where jobname = 'triada-planner-tg';
  if j is not null then perform cron.alter_job(j, schedule => '5 * * * *'); end if;
end $$;
do $$ declare s text := pg_get_functiondef('public.planner_tg_claim(timestamptz, int)'::regprocedure); begin
  execute replace(s, E'\n        and not exists (select 1 from public.kitten_brief_owners bo where bo.owner_id = p.id)   -- сводки Нусайбы', '');
end $$;
create or replace function public.planner_tg_set(p_on boolean) returns jsonb
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare chat text;
begin
  if auth.uid() is null or not public.planner_can_use() then raise exception 'planner_no_access' using errcode = '42501'; end if;
  if p_on is null then raise exception 'planner_bad_value' using errcode = '22023'; end if;
  if p_on then
    select tg_user_id into chat from public.profiles where id = auth.uid();
    if chat is null then raise exception 'planner_tg_not_linked' using errcode = '22023'; end if;
    insert into public.planner_tg_optin (owner_id, tg_user_id) values (auth.uid(), chat)
    on conflict (owner_id) do update set tg_user_id = excluded.tg_user_id, created_at = now();
  else
    delete from public.planner_tg_optin where owner_id = auth.uid();
  end if;
  return public.planner_tg_state();
end $$;
drop function if exists public._kitten_brief_may(uuid, text, jsonb), public.kitten_briefs_home(), public.kitten_brief_save(uuid, jsonb), public.kitten_brief_del(uuid), public.kitten_brief_try(jsonb, boolean),
  public.kitten_brief_seen(uuid[]), public.kitten_briefs_tick(timestamptz, int), public.kitten_briefs_claim(timestamptz, int), public._kitten_brief_in(jsonb),
  public._kitten_brief_seed(uuid, timestamptz), public._kitten_brief_data(uuid, text, text, uuid[], text[], timestamptz),
  public._kitten_brief_tasks(uuid, uuid, text, uuid[], timestamptz), public._kitten_brief_next(int[], time, timestamptz);
drop table if exists public.kitten_brief_runs, public.kitten_briefs, public.kitten_brief_owners;
delete from public.deadline_reminders where entity_type = 'kitten_brief';
commit;
