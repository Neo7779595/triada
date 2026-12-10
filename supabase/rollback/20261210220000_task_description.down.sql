-- Откат миграции 20261210220000_task_description.sql — только вручную, два шага:
--   1) заново применить supabase/migrations/20261210210000_task_stage_clear.sql
--      (функции вернутся к телам без описания);
--   2) выполнить этот файл — столбец уйдёт, описания пропадут.
-- Этот каталог не входит в supabase/migrations и сам не применяется.

begin;
set local lock_timeout = '3s';
alter table public.project_tasks drop constraint if exists project_tasks_description_len;
alter table public.project_tasks drop column if exists description;
commit;
