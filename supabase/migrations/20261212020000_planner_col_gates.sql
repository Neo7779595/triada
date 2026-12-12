-- Планёрка · условия входа в колонку («пускать сюда, только если…»).
--
-- planner_columns.gates — text[] из значений:
--   subs_done — все подзадачи закрыты;  due — есть срок;  cat — есть сфера.
-- Пусто ('{}') — условий нет. Соблюдает их кабинет перед переносом задачи (это правило работы, а не защита:
-- доска личная, владелец может обойти только своё правило); база хранит и проверяет только формат.
-- Понадобится строже (общие доски, отчёты) — триггер before update of column_id on planner_tasks, сверяющий gates.
-- Доступ — как у колонки: политика planner_columns_own (только владелец). Новых прав нет.

begin;
set local lock_timeout = '3s';

alter table public.planner_columns add column if not exists gates text[] not null default '{}'::text[];

do $$
begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.planner_columns'::regclass and conname = 'planner_columns_gates_ok') then
    alter table public.planner_columns add constraint planner_columns_gates_ok
      check (case when coalesce(array_ndims(gates), 1) <> 1 or coalesce(array_lower(gates, 1), 1) <> 1 then false      -- сначала форма: одномерный, с 1
                  else cardinality(gates) <= 3 and gates <@ array['subs_done','due','cat']::text[] and array_position(gates, null) is null end);
  end if;
end $$;

commit;

-- Откат: supabase/rollback/20261212020000_planner_col_gates.down.sql
