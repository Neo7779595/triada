-- Файлы брифов: хранилище закрыто, файл открывают клиент проекта и команда, которая видит проект.
-- Применять после выкладки кабинета, который открывает файлы по временной ссылке (bfSign в index.html).
-- Пути: «<проект>/<файл>» — ответы, «banner/<проект>/<файл>» — обложка брифа. Повторный запуск безопасен.
begin;
set local lock_timeout = '3s';

create or replace function public.brief_file_ok(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_super() or exists (
    select 1 from public.profiles me
      join public.projects pr on pr.id::text = case when split_part(p_name, '/', 1) = 'banner' then split_part(p_name, '/', 2) else split_part(p_name, '/', 1) end
     where me.id = auth.uid() and me.archived_at is null
       and (pr.client_id = me.id
            or (me.role::text in ('agency_owner', 'member') and pr.agency_id = me.agency_id
                and (public.rls_scope_all() or pr.id = any (public.rls_member_projects())))))
$$;
revoke all on function public.brief_file_ok(text) from public;
grant execute on function public.brief_file_ok(text) to anon, authenticated, service_role;

drop policy if exists brief_files_read on storage.objects;
drop policy if exists brief_files_insert on storage.objects;
create policy brief_files_read on storage.objects for select to authenticated
  using (bucket_id = 'brief-files' and public.brief_file_ok(name));
create policy brief_files_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'brief-files' and public.brief_file_ok(name));

update storage.buckets set public = false, file_size_limit = 15728640 where id = 'brief-files';
commit;
