-- Кабинет клиента обновляется сам: документы, PDF-презентации, доска Miro и контент-план — в живых обновлениях.
-- Права не меняются: о новой или изменённой строке узнаёт только тот, кому её и так отдают правила чтения (RLS).
-- Удаление Supabase рассылает всем подписчикам, но в нём только номер удалённой строки.
-- Публикации supabase_realtime нет на временном Postgres проб — там шаг просто пропускается.
do $$ declare t text; begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['project_documents', 'project_presentations', 'miro_boards', 'content_shares', 'content_approvals'] loop
      if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;
