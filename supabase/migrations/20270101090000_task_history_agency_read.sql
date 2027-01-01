-- Журнал задач агентства (без проекта) не читал никто, кроме администратора платформы: оба правила доступа писались
-- под проекты. Поэтому закрытая задача агентства не попадала ни на карту команды, ни в рейтинг, ни в KPI, хотя их расчёт
-- такие задачи принимает (решение владельца: считать и проекты, и агентство).
--
-- Правило: строку журнала видит тот, кому видна сама задача. Отдельных прав не заводим — что кому открыто, решают
-- правила project_tasks (вся команда, участники, владелец и директор). Задачу удалили или перенесли в проект — строки без
-- проекта о ней не видны. Список видимых задач база собирает один раз на запрос, а не на каждую строку.
-- Гостю без входа журнал закрыт, как и был: правило только для authenticated.
begin;
set local lock_timeout = '3s';

drop policy if exists taskhist_agency_read on public.task_history;
create policy taskhist_agency_read on public.task_history for select to authenticated
  using (project_id is null and task_id in (select t.id from public.project_tasks t where t.project_id is null));

-- ограничивающее правило отсекало строки без проекта у тех, кому открыты не все проекты
alter policy taskhist_scope_restrict on public.task_history using (
  (select public.rls_scope_all())
  or coalesce(project_id = any ((select public.rls_member_projects())::uuid[]), false)
  or coalesce(project_id = any ((select public.rls_client_projects())::uuid[]), false)
  or project_id is null);

commit;
