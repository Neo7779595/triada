-- Откат 20261226140000_project_tables. Сохранённые дашборды удаляются безвозвратно.
begin;
drop table if exists public.project_tables;
commit;
