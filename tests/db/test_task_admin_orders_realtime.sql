-- Живые заявки администратора. На временном Postgres публикации Supabase нет — создаём её и прогоняем миграцию дважды.
create publication supabase_realtime;
\ir ../../supabase/migrations/20261223140000_admin_orders_realtime.sql
\ir ../../supabase/migrations/20261223140000_admin_orders_realtime.sql
create temp table _rt(n serial, name text, ok boolean);
insert into _rt(name, ok) values
  ('заказы — в живых обновлениях', exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'orders')),
  ('лишних таблиц миграция не публикует', (select count(*) from pg_publication_tables where pubname = 'supabase_realtime') = 1),
  ('строку заказа по-прежнему охраняют правила доступа', (select relrowsecurity from pg_class where oid = 'public.orders'::regclass)),
  ('читать заказы может только администратор: другое правило чтения не появилось', (select count(*) from pg_policies where schemaname = 'public' and tablename = 'orders' and cmd in ('SELECT', 'ALL')) = 1
    and exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'orders' and qual ~ 'superadmin|is_super'));
drop publication supabase_realtime;
select case when ok then '  ✓ ' else '  ✗ ' end || name from _rt order by n;
select (select count(*) from _rt where ok) || ' ok · ' || (select count(*) from _rt where not ok) || ' fail';
