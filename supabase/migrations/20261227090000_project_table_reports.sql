-- Отчёт клиенту из сохранённого дашборда.
--
-- Клиент получает готовый снимок: только отмеченные агентством показатели, уже
-- посчитанные. Строк исходной таблицы и скрытых показателей в payload нет, поэтому
-- их нельзя достать и в обход экрана. Отдельно от reports: последний отчёт оттуда
-- читают бот и мини-приложение, и чужой по виду отчёт испортил бы им сводку.
--
-- Один дашборд — один отчёт у клиента: повторная отправка обновляет его.

begin;
set local lock_timeout = '3s';
set local statement_timeout = '60s';

create table if not exists public.project_table_reports (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  table_id uuid not null unique references public.project_tables(id) on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 200),
  payload jsonb not null check (jsonb_typeof(payload) = 'object' and octet_length(payload::text) <= 1500000),
  created_by uuid default auth.uid(),
  published_at timestamptz not null default now()
);
create index if not exists project_table_reports_project_idx on public.project_table_reports (project_id, published_at desc);

alter table public.project_table_reports enable row level security;
revoke all on public.project_table_reports from public, anon, authenticated;
-- Автора клиенту не показываем, дату ставит база.
grant select (id, project_id, table_id, title, payload, published_at) on public.project_table_reports to authenticated;
grant insert (id, project_id, table_id, title, payload) on public.project_table_reports to authenticated;
grant update (title, payload) on public.project_table_reports to authenticated;
grant delete on public.project_table_reports to authenticated;
grant all on public.project_table_reports to service_role;

create or replace function public.project_table_reports_stamp() returns trigger
language plpgsql set search_path to 'public', 'pg_temp' as $$
begin new.published_at := now(); return new; end $$;
revoke all on function public.project_table_reports_stamp() from public, anon, authenticated;
drop trigger if exists project_table_reports_stamp on public.project_table_reports;
create trigger project_table_reports_stamp before insert or update on public.project_table_reports
  for each row execute function public.project_table_reports_stamp();

-- Сотрудник с доступом к части проектов видит и отправляет только в них.
drop policy if exists project_table_reports_scope on public.project_table_reports;
create policy project_table_reports_scope on public.project_table_reports
  as restrictive for all
  using ((select rls_scope_all())
    or coalesce(project_id = any ((select rls_member_projects())::uuid[]), false)
    or coalesce(project_id = any ((select rls_client_projects())::uuid[]), false))
  with check ((select rls_scope_all()) or coalesce(project_id = any ((select rls_member_projects())::uuid[]), false));

drop policy if exists project_table_reports_read on public.project_table_reports;
create policy project_table_reports_read on public.project_table_reports for select using (
  exists (select 1 from public.projects p
    where p.id = project_table_reports.project_id and p.agency_id = (select my_agency()) and (select can_view('projects'))));

-- Дашборд обязан быть из того же проекта: чужой к отчёту не привязать.
drop policy if exists project_table_reports_write on public.project_table_reports;
create policy project_table_reports_write on public.project_table_reports for all
  using (exists (select 1 from public.projects p
    where p.id = project_table_reports.project_id and p.agency_id = (select my_agency()) and (select can_edit('projects'))))
  with check (exists (select 1 from public.projects p
    where p.id = project_table_reports.project_id and p.agency_id = (select my_agency()) and (select can_edit('projects')))
    and exists (select 1 from public.project_tables t
      where t.id = project_table_reports.table_id and t.project_id = project_table_reports.project_id));

-- Клиент: свой проект, и раздел «Отчёты» ему открыт.
drop policy if exists project_table_reports_client on public.project_table_reports;
create policy project_table_reports_client on public.project_table_reports for select using (
  coalesce(project_id = any ((select rls_client_projects())::uuid[]), false)
  and not coalesce(cl_module_hidden(project_id, 'reports'), false));

drop trigger if exists agency_frozen_guard on public.project_table_reports;
create trigger agency_frozen_guard before insert or update or delete on public.project_table_reports
  for each statement execute function public.agency_frozen_guard();

commit;

-- ─── Откат: supabase/rollback/20261227090000_project_table_reports.down.sql ───
