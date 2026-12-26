-- Сохранённые таблицы проекта: файл, из которого платформа собрала дашборд, и ответы человека.
--
-- Лежат прочитанные ячейки, а не сам файл: дашборд каждый раз считается из них заново.
-- Права как у рекламы: видит и меняет только своё агентство и только в своих проектах.
-- Клиент не видит ничего: ему уйдёт отдельный, отправленный руками отчёт.

begin;
set local lock_timeout = '3s';
set local statement_timeout = '60s';

create table if not exists public.project_tables (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 200),
  file_name text check (length(file_name) <= 300),
  -- 4 МБ текста — примерно 60 тысяч строк по пять колонок.
  data jsonb not null check (jsonb_typeof(data) = 'array' and octet_length(data::text) <= 4500000),
  state jsonb not null default '{}'::jsonb check (jsonb_typeof(state) = 'object' and octet_length(state::text) <= 100000),
  rows_total int not null default 0 check (rows_total >= 0),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists project_tables_project_idx on public.project_tables (project_id, updated_at desc);

alter table public.project_tables enable row level security;
revoke all on public.project_tables from public, anon, authenticated;
grant select, delete on public.project_tables to authenticated;
-- Автора и дату ставит база: подписать таблицу чужим именем нельзя.
grant insert (id, project_id, title, file_name, data, state, rows_total, updated_at) on public.project_tables to authenticated;
-- Проект, автора и дату создания поменять нельзя: таблица не переезжает к другому клиенту.
grant update (title, data, state, rows_total, file_name, updated_at) on public.project_tables to authenticated;
grant all on public.project_tables to service_role;

drop policy if exists project_tables_scope on public.project_tables;
create policy project_tables_scope on public.project_tables
  as restrictive for all
  using ((select rls_scope_all()) or coalesce(project_id = any ((select rls_member_projects())::uuid[]), false))
  with check ((select rls_scope_all()) or coalesce(project_id = any ((select rls_member_projects())::uuid[]), false));

drop policy if exists project_tables_read on public.project_tables;
create policy project_tables_read on public.project_tables for select using (
  exists (select 1 from public.projects p
    where p.id = project_tables.project_id and p.agency_id = (select my_agency()) and (select can_view('projects'))));

drop policy if exists project_tables_write on public.project_tables;
create policy project_tables_write on public.project_tables for all
  using (exists (select 1 from public.projects p
    where p.id = project_tables.project_id and p.agency_id = (select my_agency()) and (select can_edit('projects'))))
  with check (exists (select 1 from public.projects p
    where p.id = project_tables.project_id and p.agency_id = (select my_agency()) and (select can_edit('projects'))));

-- Замороженное агентство ничего не пишет — как и во всех остальных таблицах.
drop trigger if exists agency_frozen_guard on public.project_tables;
create trigger agency_frozen_guard before insert or update or delete on public.project_tables
  for each statement execute function public.agency_frozen_guard();

commit;

-- ─── Откат: supabase/rollback/20261226140000_project_tables.down.sql ───
