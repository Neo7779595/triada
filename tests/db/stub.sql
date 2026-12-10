-- Минимальная копия той части Supabase, на которую опираются миграции
-- презентаций: роли, auth.uid(), storage, таблицы и правила доступа.
-- Функции-помощники перенесены из боевой базы как есть (2026-12-09).

create extension if not exists pgcrypto;

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
end $$;

create schema if not exists auth;
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

create schema if not exists storage;
create table storage.buckets (
  id text primary key, name text not null, public boolean default false,
  file_size_limit bigint, allowed_mime_types text[]
);
create table storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets(id), name text not null,
  -- как в Supabase: сервис хранилища пишет автора в owner и owner_id
  owner uuid default auth.uid(), owner_id text default auth.uid()::text
);
alter table storage.objects enable row level security;
create or replace function storage.foldername(name text) returns text[] language plpgsql as $$
declare _parts text[];
begin
  select string_to_array(name, '/') into _parts;
  return _parts[1:array_length(_parts, 1) - 1];
end $$;

create table public.agencies (id uuid primary key, name text);
create table public.profiles (
  id uuid primary key, agency_id uuid references public.agencies(id), role text,
  is_director boolean default false, permissions jsonb default '{}'::jsonb
);
create table public.projects (
  id uuid primary key, agency_id uuid references public.agencies(id), client_id uuid,
  name text, logo text, logo_url text, service text, category text, status text,
  mrr bigint, created_at timestamptz default now(), cl_hidden jsonb, tg_chat_id text
);
create table public.project_members (project_id uuid, member_id uuid);
create table public.miro_boards (
  id uuid primary key default gen_random_uuid(), project_id uuid, board_id text, client_visible boolean
);
create table public.reports (
  id uuid primary key default gen_random_uuid(), project_id uuid, title text, kind text,
  published_at timestamptz default now(), payload jsonb
);

-- ─── помощники (как в боевой базе) ───
create or replace function public.my_agency() returns uuid language sql stable security definer set search_path to 'public' as $$
  select agency_id from profiles where id = auth.uid() $$;
create or replace function public.my_role() returns text language sql stable security definer set search_path to 'public' as $$
  select role from public.profiles where id = auth.uid() $$;
create or replace function public.is_super() returns boolean language sql stable security definer set search_path to 'public' as $$
  select coalesce((select role = 'superadmin' from profiles where id = auth.uid()), false) $$;
create or replace function public.can_view(mod text) returns boolean language sql stable security definer set search_path to 'public' as $$
  select case (select role from profiles where id = auth.uid())
    when 'superadmin' then true when 'agency_owner' then true
    when 'member' then coalesce(((select permissions from profiles where id = auth.uid()) #>> array[mod,'view'])::boolean, false)
    else false end $$;
create or replace function public.can_edit(mod text) returns boolean language sql stable security definer set search_path to 'public' as $$
  select case (select role from profiles where id = auth.uid())
    when 'superadmin' then true when 'agency_owner' then true
    when 'member' then coalesce(((select permissions from profiles where id = auth.uid()) #>> array[mod,'edit'])::boolean, false)
    else false end $$;
create or replace function public.can_bypass_project_scope() returns boolean language sql stable security definer set search_path to 'public' as $$
  select coalesce((select (p.role in ('superadmin','agency_owner')) or p.is_director from profiles p where p.id = auth.uid()), false) $$;
create or replace function public.my_project_scope() returns text language sql stable security definer set search_path to 'public' as $$
  select coalesce(nullif((select p.permissions->'projects'->>'scope' from profiles p where p.id = auth.uid()), ''), 'all') $$;
create or replace function public.can_see_project(pid uuid) returns boolean language sql stable security definer set search_path to 'public' as $$
  select can_bypass_project_scope() or my_project_scope() = 'all'
    or exists (select 1 from project_members pm where pm.project_id = pid and pm.member_id = auth.uid()) $$;
create or replace function public.is_client_of(pid uuid) returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from projects where id = pid and client_id = auth.uid()) $$;
create or replace function public.cl_module_hidden(pid uuid, key text) returns boolean language sql stable security definer set search_path to 'public' as $$
  select coalesce((select (p.cl_hidden ? key) from public.projects p where p.id = pid), false) $$;

-- ─── правила доступа, которые миграция трогает или на которые опирается ───
alter table public.projects enable row level security;
create policy projects_super_all on public.projects for all using (is_super()) with check (is_super());
create policy projects_agency_read on public.projects for select using ((agency_id = my_agency()) and (can_view('projects') or can_view('finance')));
create policy projects_scope_restrict on public.projects as restrictive for select using (can_see_project(id) or (client_id = auth.uid()));
create policy projects_agency_update on public.projects for update using ((agency_id = my_agency()) and can_edit('projects')) with check (agency_id = my_agency());

alter table public.miro_boards enable row level security;
create policy miro_boards_client_read on public.miro_boards for select using (client_visible and is_client_of(project_id) and (not cl_module_hidden(project_id, 'board')));
create policy miro_boards_read on public.miro_boards for select using ((exists (select 1 from projects p where p.id = miro_boards.project_id and p.agency_id = my_agency())) and can_see_project(project_id));

alter table public.reports enable row level security;
create policy reports_read on public.reports for select using ((exists (select 1 from projects p where p.id = reports.project_id and p.agency_id = my_agency() and can_view('projects'))) or is_client_of(project_id));
-- как в боевой базе (сверено 2026-12-10): ограничивающая, иначе владелец любого агентства читал бы чужие отчёты
create policy reports_scope_restrict on public.reports as restrictive for select using (can_see_project(project_id) or is_client_of(project_id));
create policy client_select_own_reports on public.reports for select using (is_client_of(project_id));
create policy reports_super_all on public.reports for all using (is_super()) with check (is_super());

create view public.client_projects as
  select id, name, logo, logo_url, service, category, status, mrr, created_at, cl_hidden, client_id, tg_chat_id
    from projects p where client_id = auth.uid();

grant usage on schema public, auth, storage to authenticated, anon;
grant all on all tables in schema public to authenticated;
grant all on all tables in schema storage to authenticated;
alter default privileges in schema public grant all on tables to authenticated;
