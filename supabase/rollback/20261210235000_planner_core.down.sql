-- Откат 20261210235000_planner_core.sql — только вручную. Удаляет Планёрку
-- вместе со всеми личными записями сотрудников: перед этим выгрузите их.
-- Этот каталог не входит в supabase/migrations и сам не применяется.

begin;
set local lock_timeout = '3s';
drop function if exists public.planner_columns_reorder(uuid[]);
drop function if exists public.planner_categories_reorder(uuid[]);
drop function if exists public.planner_column_delete(uuid, uuid);
drop function if exists public.planner_bootstrap(text);
drop table if exists public.planner_task_moves;
drop table if exists public.planner_tasks;
drop table if exists public.planner_categories;
drop table if exists public.planner_columns;
drop function if exists public.planner_tasks_log_move();
drop function if exists public.planner_tasks_guard();
drop function if exists public.planner_categories_guard();
drop function if exists public.planner_columns_done_sync();
drop function if exists public.planner_columns_guard();
drop function if exists public.planner_can_use();
commit;
