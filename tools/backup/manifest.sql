-- Опись базы: по каждой таблице — сколько строк и отпечаток содержимого, по каждому правилу, функции, триггеру — отпечаток текста.
-- Одинаковая опись у оригинала и у восстановленной базы значит, что копия полная. Самих данных в описи нет.
\set QUIET on
\pset format unaligned
\pset tuples_only on
\pset fieldsep '\t'
set search_path = ''; set timezone = 'UTC'; set datestyle = 'ISO, YMD'; set intervalstyle = 'postgres'; set extra_float_digits = 1; set bytea_output = 'hex';
select format('select %L, count(*), pg_catalog.md5(coalesce(string_agg(pg_catalog.md5(t::text), '''' order by pg_catalog.md5(t::text) collate "C"), '''')) from %I.%I t', 'table ' || n.nspname || '.' || c.relname, n.nspname, c.relname)
  from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace
  where c.relkind = 'r' and n.nspname in ('public', 'auth', 'storage', 'supabase_migrations')
    -- открытые входы не копируем: после восстановления люди просто войдут заново
    and not (n.nspname = 'auth' and c.relname in ('sessions', 'refresh_tokens', 'flow_state', 'one_time_tokens', 'mfa_amr_claims', 'mfa_challenges'))
  order by 1
\gexec
select 'policy ' || schemaname || '.' || tablename || '.' || policyname, 1, md5(concat_ws('|', permissive, roles::text, cmd, qual, with_check)) from pg_catalog.pg_policies where schemaname in ('public', 'storage') order by 1 collate "C";
select 'function ' || p.oid::pg_catalog.regprocedure::text, 1, md5(pg_catalog.pg_get_functiondef(p.oid)) from pg_catalog.pg_proc p
  where p.pronamespace = 'public'::pg_catalog.regnamespace and p.prokind in ('f', 'p') and not exists (select 1 from pg_catalog.pg_depend d where d.objid = p.oid and d.deptype = 'e') order by 1 collate "C";
select 'trigger ' || t.tgrelid::pg_catalog.regclass::text || '.' || t.tgname, 1, md5(pg_catalog.pg_get_triggerdef(t.oid) || t.tgenabled::text) from pg_catalog.pg_trigger t join pg_catalog.pg_class c on c.oid = t.tgrelid
  where not t.tgisinternal and c.relnamespace = 'public'::pg_catalog.regnamespace order by 1 collate "C";
select 'constraint ' || r.conrelid::pg_catalog.regclass::text || '.' || r.conname, 1, md5(pg_catalog.pg_get_constraintdef(r.oid)) from pg_catalog.pg_constraint r
  where r.connamespace = 'public'::pg_catalog.regnamespace and r.conrelid <> 0 order by 1 collate "C";
select 'rights ' || c.oid::pg_catalog.regclass::text, 1, md5(string_agg(u.r || x.p || pg_catalog.has_table_privilege(u.r, c.oid, x.p)::text, '' order by u.r, x.p) || c.relrowsecurity::text) from pg_catalog.pg_class c
  cross join (values ('anon'), ('authenticated')) u(r) cross join (values ('select'), ('insert'), ('update'), ('delete')) x(p) where c.relnamespace = 'public'::pg_catalog.regnamespace and c.relkind in ('r', 'v') group by c.oid, c.relrowsecurity order by 1 collate "C";
select 'calls ' || p.oid::pg_catalog.regprocedure::text, 1, pg_catalog.has_function_privilege('anon', p.oid, 'execute')::text || pg_catalog.has_function_privilege('authenticated', p.oid, 'execute')::text from pg_catalog.pg_proc p
  where p.pronamespace = 'public'::pg_catalog.regnamespace and not exists (select 1 from pg_catalog.pg_depend d where d.objid = p.oid and d.deptype = 'e') order by 1 collate "C";
