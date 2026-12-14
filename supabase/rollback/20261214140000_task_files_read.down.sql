-- Откат 20261214140000_task_files_read: файлы задач снова читает и загружает всё агентство (первая папка = агентство профиля).
begin;
drop trigger if exists project_tasks_files_guard on public.project_tasks;
drop function if exists public.project_tasks_files_guard();
drop function if exists public._task_file_seen(text, uuid);
drop policy if exists taskfiles_select on storage.objects;
create policy taskfiles_select on storage.objects for select using (
  (bucket_id = 'task-files') and ((storage.foldername(name))[1] = (select (p.agency_id)::text as agency_id from public.profiles p where p.id = auth.uid())));
drop policy if exists taskfiles_insert on storage.objects;
create policy taskfiles_insert on storage.objects for insert with check (
  (bucket_id = 'task-files') and ((storage.foldername(name))[1] = (select (p.agency_id)::text as agency_id from public.profiles p where p.id = auth.uid())));
drop function if exists public.task_file_task_ids(text);
drop index if exists public.project_tasks_attachments_gin;
commit;
