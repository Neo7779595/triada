-- Кабинет администратора видит новые заявки, чеки и одобрения сам, без обновления страницы: orders — в живых обновлениях.
-- Права не меняются: строку заказа получает только тот, кому её и так отдают правила чтения (orders_super_all — администратор).
-- Об удалении Supabase сообщает всем подписчикам, но там только номер строки.
-- Публикации supabase_realtime нет на временном Postgres проб — там шаг просто пропускается.
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'orders') then
    alter publication supabase_realtime add table public.orders;
  end if;
end $$;
