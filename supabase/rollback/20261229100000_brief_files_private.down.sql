-- Откат 20261229100000_brief_files_private: файлы брифов снова открыты по прямой ссылке.
begin;
drop policy if exists brief_files_read on storage.objects;
drop policy if exists brief_files_insert on storage.objects;
create policy brief_files_read on storage.objects for select using (bucket_id = 'brief-files');
create policy brief_files_insert on storage.objects for insert with check (bucket_id = 'brief-files');
drop function if exists public.brief_file_ok(text);
update storage.buckets set public = true, file_size_limit = null where id = 'brief-files';
commit;
