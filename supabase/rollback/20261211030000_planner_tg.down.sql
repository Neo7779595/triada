-- Откат 20261211030000_planner_tg.sql: сводки Планёрки в Telegram перестают уходить,
-- согласия на них стираются (включать снова — каждому самому).
-- Отметки об отправке (deadline_reminders, entity_type planner_*) остаются — они безвредны.
-- Права anon/authenticated на deadline_reminders не возвращаем: правил доступа у таблицы нет.
-- Функцию tg-planner после отката можно удалить в Supabase (Edge Functions).
begin;
set local lock_timeout = '3s';
do $$ begin
  if to_regclass('cron.job') is not null and exists (select 1 from cron.job where jobname = 'triada-planner-tg') then
    perform cron.unschedule('triada-planner-tg');
  end if;
end $$;
drop function if exists public.planner_tg_set(boolean);
drop function if exists public.planner_tg_state();
drop function if exists public.planner_tg_claim(timestamptz, int);
drop function if exists public.planner_tg_ok(uuid);
drop function if exists public.planner_tg_item(text, date, text);
drop table if exists public.planner_tg_optin;
commit;
