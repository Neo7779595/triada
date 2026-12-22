-- Живые обновления кабинета клиента. На временном Postgres публикации Supabase нет —
-- создаём её и прогоняем миграцию ещё раз (дважды: повтор не должен падать).
create table if not exists public.content_shares (id uuid primary key);      -- в заглушке этих двух таблиц нет
create table if not exists public.content_approvals (id uuid primary key);
create publication supabase_realtime;
\ir ../../supabase/migrations/20261223120000_client_realtime.sql
\ir ../../supabase/migrations/20261223120000_client_realtime.sql
create temp table _rt(n serial, name text, ok boolean);
insert into _rt(name, ok) select 'в живых обновлениях есть ' || t, exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = t)
  from unnest(array['project_documents', 'project_presentations', 'miro_boards', 'content_shares', 'content_approvals']) t;
insert into _rt(name, ok) values ('лишних таблиц миграция не публикует', (select count(*) from pg_publication_tables where pubname = 'supabase_realtime') = 5);
insert into _rt(name, ok) select 'строку ' || t || ' по-прежнему охраняют правила доступа', (select relrowsecurity from pg_class where oid = ('public.' || t)::regclass)
  from unnest(array['project_presentations', 'miro_boards']) t;   -- у project_documents в заглушке правил нет, в боевой базе они есть
drop publication supabase_realtime;
select case when ok then '  ✓ ' else '  ✗ ' end || name from _rt order by n;
select (select count(*) from _rt where ok) || ' ok · ' || (select count(*) from _rt where not ok) || ' fail';
