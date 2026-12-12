-- Планёрка · правила колонки по времени.
--
-- planner_columns.stale_days — «если задача лежит здесь дольше N дней»: кабинет отмечает её на карточке
--   и подсказывает в «Моём дне» («Застряли»). null — не отмечать. 1…365.
--   Дни считаются от planner_tasks.column_since — его ставит сама база при переносе в другую колонку.
-- planner_columns.done_days — сколько дней показывать сделанные на доске (для колонки «готово»).
--   null — как было (14), 0 — все, 1…365. Старые только прячутся под «Показать»: не удаляются и не переносятся.
-- Доступ — как у колонки: политика planner_columns_own (только владелец). Новых прав нет.

begin;
set local lock_timeout = '3s';

alter table public.planner_columns add column if not exists stale_days smallint;
alter table public.planner_columns add column if not exists done_days smallint;

do $$
begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.planner_columns'::regclass and conname = 'planner_columns_stale_days_ok') then
    alter table public.planner_columns add constraint planner_columns_stale_days_ok check (stale_days is null or stale_days between 1 and 365);
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.planner_columns'::regclass and conname = 'planner_columns_done_days_ok') then
    alter table public.planner_columns add constraint planner_columns_done_days_ok check (done_days is null or done_days between 0 and 365);
  end if;
end $$;

commit;

-- Откат: supabase/rollback/20261212030000_planner_col_time.down.sql
