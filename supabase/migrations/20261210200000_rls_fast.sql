-- Быстрые правила доступа. Кто что видит — не меняется ни для одной роли.
--
-- Правила вызывали проверки на каждую строку: «видит ли человек проект»
-- (can_see_project — три чтения профиля и команды), «клиент ли он проекта»
-- (is_client_of), роль и права (is_super, my_agency, can_view…). У истории
-- задач DETROYD это ~1 400 строк × десяток вызовов: 0,23 с на запрос, а таких
-- запросов при входе и после каждой правки — пять-семь.
--
-- Теперь всё, что зависит только от вошедшего человека, считается один раз на
-- запрос (подзапрос `(SELECT f())` Postgres вычисляет один раз), а проверка
-- проекта — сравнением с готовым списком его проектов:
--   can_see_project(x) → (SELECT rls_scope_all()) OR COALESCE(x = ANY((SELECT rls_member_projects())::uuid[]), false)
--   is_client_of(x)    → COALESCE(x = ANY((SELECT rls_client_projects())::uuid[]), false)
-- Это то же самое по смыслу: can_see_project = «обходит ограничение» ИЛИ
-- «видит все проекты» ИЛИ «состоит в команде проекта»; is_client_of = «клиент
-- проекта». COALESCE даёт false там, где раньше был false (проект не указан).
--
-- Правила переписываются по тексту, поэтому миграция охватывает все правила
-- схемы public (правила хранилища storage.objects не трогаем — они остаются как были), а повторный запуск ничего не меняет: обёрнутое `SELECT f()`
-- второй раз не оборачивается. Правило, где имя функции стоит внутри строки
-- в кавычках, не трогаем — подмена поменяла бы саму строку.
--
-- Само правило «кто видит проект» живёт в одном месте — rls_scope_all,
-- rls_member_projects, rls_client_projects. Старые can_see_project и is_client_of
-- (ими пользуются хранилище и серверные функции) теперь опираются на них же,
-- чтобы правка правила не разошлась между политиками и остальным.
--
-- Новые политики пишем сразу в быстром виде:
--   (SELECT rls_scope_all()) OR COALESCE(x = ANY((SELECT rls_member_projects())::uuid[]), false)
--   (SELECT is_super()), (SELECT my_agency()), (SELECT can_view('projects'))
-- Медленная форма останется верной, только медленной; test_rls_fast её поймает.

begin;
set local lock_timeout = '3s';
set local statement_timeout = '60s';

create or replace function public.rls_scope_all() returns boolean
language sql stable security definer set search_path to 'public' as $$
  select public.can_bypass_project_scope() or public.my_project_scope() = 'all'
$$;

create or replace function public.rls_member_projects() returns uuid[]
language sql stable security definer set search_path to 'public' as $$
  select coalesce(array_agg(pm.project_id), '{}'::uuid[]) from public.project_members pm where pm.member_id = auth.uid()
$$;

create or replace function public.rls_client_projects() returns uuid[]
language sql stable security definer set search_path to 'public' as $$
  select coalesce(array_agg(p.id), '{}'::uuid[]) from public.projects p where p.client_id = auth.uid()
$$;

-- Отдают только данные самого вошедшего — как и функции, которые они заменяют.
grant execute on function public.rls_scope_all(), public.rls_member_projects(), public.rls_client_projects() to public;

create or replace function public.can_see_project(pid uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select public.rls_scope_all() or coalesce(pid = any(public.rls_member_projects()), false)
$$;

create or replace function public.is_client_of(pid uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select coalesce(pid = any(public.rls_client_projects()), false)
$$;

-- Прежний текст каждого правила — для отката. Повторный запуск первую копию не затирает.
-- Таблица закрыта: RLS включена, прав у anon и authenticated нет.
create table if not exists public._rls_policy_backup (
  schemaname text, tablename text, policyname text, qual text, with_check text,
  saved_at timestamptz default now(), primary key (schemaname, tablename, policyname)
);
alter table public._rls_policy_backup enable row level security;
revoke all on public._rls_policy_backup from public, anon, authenticated;
insert into public._rls_policy_backup (schemaname, tablename, policyname, qual, with_check)
  select schemaname, tablename, policyname, qual, with_check from pg_policies where schemaname = 'public'
  on conflict do nothing;

-- `= ANY ((SELECT f())::uuid[])`: приведение обязательно — без него Postgres читает
-- `ANY (подзапрос)` как сравнение со строками подзапроса и падает на типах.
create or replace function public._rls_fast(e text) returns text
language plpgsql immutable as $$
declare r text := e;
begin
  if r is null then return null; end if;
  r := regexp_replace(r, '(^|[^A-Za-z0-9_.])(?:public\.)?can_see_project\(([A-Za-z0-9_.]+)\)',
    '\1((SELECT public.rls_scope_all()) OR COALESCE((\2 = ANY ((SELECT public.rls_member_projects())::uuid[])), false))', 'g');
  r := regexp_replace(r, '(^|[^A-Za-z0-9_.])(?:public\.)?is_client_of\(([A-Za-z0-9_.]+)\)',
    '\1COALESCE((\2 = ANY ((SELECT public.rls_client_projects())::uuid[])), false)', 'g');
  r := regexp_replace(r,
    '(^|[^A-Za-z0-9_.])(?<!SELECT )((?:public\.)?(?:is_super|my_agency|my_agency_id|my_role)\(\)|auth\.uid\(\)|(?:public\.)?(?:can_view|can_edit)\(''[A-Za-z0-9_]+''(?:::text)?\))',
    '\1(SELECT \2)', 'g');
  return r;
end $$;

do $$
declare p record; nq text; nc text; slow text;
begin
  for p in select schemaname, tablename, policyname, qual, with_check from pg_policies where schemaname = 'public' loop
    if exists (select 1 from regexp_matches(coalesce(p.qual, '') || ' ' || coalesce(p.with_check, ''), '''((?:[^'']|'''')*)''', 'g') m
                where m[1] ~ '(can_see_project|is_client_of|is_super|my_agency|my_role|auth\.uid|can_view|can_edit)') then
      raise notice 'rls_fast: % на %: имя функции внутри строки — оставлено как было', p.policyname, p.tablename;
      continue;
    end if;
    nq := public._rls_fast(p.qual);
    nc := public._rls_fast(p.with_check);
    if nq is distinct from p.qual then
      execute format('alter policy %I on %I.%I using (%s)', p.policyname, p.schemaname, p.tablename, nq);
    end if;
    if nc is distinct from p.with_check then
      execute format('alter policy %I on %I.%I with check (%s)', p.policyname, p.schemaname, p.tablename, nc);
    end if;
  end loop;
  select string_agg(tablename || '.' || policyname, ', ') into slow from pg_policies
   where schemaname = 'public'
     and coalesce(qual, '') || ' ' || coalesce(with_check, '') ~ '(^|[^A-Za-z0-9_.])(can_see_project|is_client_of)\(';
  if slow is not null then raise notice 'rls_fast: остались медленные проверки проекта: %', slow; end if;
end $$;

drop function public._rls_fast(text);

commit;

-- ─── Откат (вручную, если понадобится) ───────────────────────────────────
-- Политики — прежним текстом из public._rls_policy_backup:
--   do $$ declare b record; begin for b in select * from public._rls_policy_backup loop
--     if b.qual is not null then execute format('alter policy %I on %I.%I using (%s)', b.policyname, b.schemaname, b.tablename, b.qual); end if;
--     if b.with_check is not null then execute format('alter policy %I on %I.%I with check (%s)', b.policyname, b.schemaname, b.tablename, b.with_check); end if;
--   end loop; end $$;
-- Функции
-- can_see_project и is_client_of — прежними телами:
--   can_see_project: select can_bypass_project_scope() or my_project_scope() = 'all'
--                    or exists (select 1 from project_members pm where pm.project_id = pid and pm.member_id = auth.uid())
--   is_client_of:    select exists (select 1 from projects where id = pid and client_id = auth.uid())
