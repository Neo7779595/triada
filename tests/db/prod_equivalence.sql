-- Сверка на боевых данных перед применением 20261210200000_rls_fast.sql.
-- Только чтение: всё — во временных объектах и откатывается (rollback в конце).
-- Для каждого правила доступа схемы public, каждого человека из profiles и
-- анонима, каждой строки таблицы сравнивает прежнее выражение и переписанное.
-- Ждём mismatches = 0. Запускать от postgres (обходит RLS), прямо перед применением.
-- Переписывание здесь — копия _rls_fast из миграции, только помощники во pg_temp.

begin;
create function pg_temp.rls_scope_all() returns boolean language sql stable as $$ select public.can_bypass_project_scope() or public.my_project_scope() = 'all' $$;
create function pg_temp.rls_member_projects() returns uuid[] language sql stable as $$ select coalesce(array_agg(pm.project_id), '{}'::uuid[]) from public.project_members pm where pm.member_id = auth.uid() $$;
create function pg_temp.rls_client_projects() returns uuid[] language sql stable as $$ select coalesce(array_agg(p.id), '{}'::uuid[]) from public.projects p where p.client_id = auth.uid() $$;
create function pg_temp.fast(e text) returns text language plpgsql immutable as $f$
declare r text := e;
begin
  if r is null then return null; end if;
  r := regexp_replace(r, '(^|[^A-Za-z0-9_.])(?:public\.)?can_see_project\(([A-Za-z0-9_.]+)\)',
    '\1((SELECT pg_temp.rls_scope_all()) OR COALESCE((\2 = ANY ((SELECT pg_temp.rls_member_projects())::uuid[])), false))', 'g');
  r := regexp_replace(r, '(^|[^A-Za-z0-9_.])(?:public\.)?is_client_of\(([A-Za-z0-9_.]+)\)',
    '\1COALESCE((\2 = ANY ((SELECT pg_temp.rls_client_projects())::uuid[])), false)', 'g');
  r := regexp_replace(r,
    '(^|[^A-Za-z0-9_.])(?<!SELECT )((?:public\.)?(?:is_super|my_agency|my_agency_id|my_role)\(\)|auth\.uid\(\)|(?:public\.)?(?:can_view|can_edit)\(''[A-Za-z0-9_]+''(?:::text)?\))',
    '\1(SELECT \2)', 'g');
  return r;
end $f$;
create temp table _chk(tbl text, pol text, part text, uid text, diff bigint, total bigint);
do $d$
declare p record; u record; part text; oldx text; newx text; n bigint; t bigint;
begin
  for p in select tablename, policyname, qual, with_check from pg_policies where schemaname = 'public' loop
    foreach part in array array['qual', 'with_check'] loop
      oldx := case part when 'qual' then p.qual else p.with_check end;
      if oldx is null then continue; end if;
      newx := pg_temp.fast(oldx);
      if newx = oldx then continue; end if;
      for u in select id::text uid from public.profiles union all select '' loop
        perform set_config('request.jwt.claims', case when u.uid = '' then '{"role":"anon"}' else json_build_object('sub', u.uid, 'role', 'authenticated')::text end, true);
        perform set_config('request.jwt.claim.sub', u.uid, true);
        execute format('select count(*) filter (where coalesce((%s), false) is distinct from coalesce((%s), false)), count(*) from public.%I', oldx, newx, p.tablename) into n, t;
        insert into _chk values (p.tablename, p.policyname, part, u.uid, n, t);
      end loop;
    end loop;
  end loop;
end $d$;
select 'expressions' k, count(distinct tbl || pol || part)::text v from _chk
union all select 'people', count(distinct uid)::text from _chk
union all select 'row_checks', sum(total)::text from _chk
union all select 'mismatches', coalesce(sum(diff), 0)::text from _chk
union all select 'mismatch_detail', string_agg(distinct tbl || '.' || pol || '/' || part, ', ') from _chk where diff > 0;
rollback;
