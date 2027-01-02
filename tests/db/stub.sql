-- Минимальная копия той части Supabase, на которую опираются миграции
-- презентаций: роли, auth.uid(), storage, таблицы и правила доступа.
-- Функции-помощники перенесены из боевой базы как есть (2026-12-09).

create extension if not exists pgcrypto;

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if;
  alter role service_role bypassrls;   -- как в Supabase: ключ службы проходит мимо политик RLS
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
create table public.project_tags (id uuid primary key default gen_random_uuid(), agency_id uuid references public.agencies(id) on delete cascade, kind text not null, name text not null, color text,
  constraint project_tags_agency_id_kind_name_key unique (agency_id, kind, name), constraint project_tags_kind_check check (kind = any (array['category','service','tariff','dept','fincat_exp','fincat_inc'])));
create table public.miro_boards (
  id uuid primary key default gen_random_uuid(), project_id uuid, board_id text, client_visible boolean
);
create table public.reports (
  id uuid primary key default gen_random_uuid(), project_id uuid, title text, kind text,
  published_at timestamptz default now(), payload jsonb
);

-- Задачи, их история и журнал событий — как в боевой базе (сверено 2026-12-10),
-- в объёме, нужном для решения по утверждению (review_decide).
alter table public.profiles add column full_name text, add column is_pm boolean default false,
  add column archived_at timestamptz, add column tg_user_id text;
alter table public.projects add column lead_id uuid, add column leads jsonb;
create table public.project_stages (id uuid primary key default gen_random_uuid(), project_id uuid, name text);
create table public.project_tasks (
  id uuid primary key default gen_random_uuid(), project_id uuid, stage_id uuid, title text,
  status text not null default 'wait', assignee_id uuid, due_date date, created_at timestamptz default now(),
  time_spent integer not null default 0, timer_started timestamptz, review_spent bigint not null default 0,
  review_started timestamptz, completed_at timestamptz, attachments jsonb, review_by uuid, review_kind text,
  constraint project_tasks_status_check check (status in ('wait','active','review','done')),
  constraint project_tasks_review_kind_chk check (review_kind is null or review_kind in ('pm','client'))
);
-- колонки задач, которые пишет update_project_task (как в боевой базе, сверено 2026-12-10)
alter table public.project_tasks add column idx integer not null default 0, add column subtasks jsonb not null default '[]'::jsonb,
  add column difficulty text, add column priority text,
  add column assignees jsonb not null default '[]'::jsonb, add column created_by uuid, add column due_time text;
alter table public.project_stages add column status text default 'wait', add column idx integer default 0;
create table public.task_history (
  id uuid primary key default gen_random_uuid(), task_id uuid, project_id uuid, task_title text,
  old_status text, new_status text, changed_by uuid, created_at timestamptz default now()
);
create table public.project_events (
  id bigserial primary key, project_id uuid, actor_id uuid, entity text, entity_id uuid, action text,
  title text, details jsonb, created_at timestamptz default now()
);
create or replace function public.pev_log(p_project uuid, p_entity text, p_entity_id uuid, p_action text, p_title text, p_details jsonb, p_actor uuid default null)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if p_project is null then return; end if;
  insert into public.project_events(project_id, actor_id, entity, entity_id, action, title, details)
  values (p_project, coalesce(auth.uid(), p_actor), p_entity, p_entity_id, p_action, nullif(p_title,''), coalesce(p_details, '{}'::jsonb));
exception when others then null;
end $$;
grant execute on function public.pev_log(uuid, text, uuid, text, text, jsonb, uuid) to public;   -- как было в бою до 20261210160000
create or replace function public.log_task_status() returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.task_history (task_id, project_id, task_title, old_status, new_status, changed_by) values (new.id, new.project_id, new.title, null, new.status, auth.uid());
  elsif new.status is distinct from old.status then
    insert into public.task_history (task_id, project_id, task_title, old_status, new_status, changed_by) values (new.id, new.project_id, new.title, old.status, new.status, auth.uid());
  end if;
  return null;
end $$;
create trigger trg_log_task_status after insert or update on public.project_tasks for each row execute function public.log_task_status();
create or replace function public.set_task_completed() returns trigger language plpgsql set search_path to 'public' as $$
begin
  if new.status = 'done' and (tg_op = 'INSERT' or old.status is distinct from 'done') then new.completed_at := coalesce(new.completed_at, now());
  elsif new.status is distinct from 'done' then new.completed_at := null; end if;
  return new;
end $$;
create trigger trg_task_completed before insert or update on public.project_tasks for each row execute function public.set_task_completed();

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

-- История задач и этапов — правила как в боевой базе (сверено 2026-12-10).
create table public.stage_history (
  id uuid primary key default gen_random_uuid(), stage_id uuid, project_id uuid, stage_name text,
  old_status text, new_status text, changed_by uuid, created_at timestamptz default now()
);
alter table public.task_history enable row level security;
create policy taskhist_read on public.task_history for select using ((exists (select 1 from projects p where p.id = task_history.project_id and p.agency_id = my_agency() and (can_view('projects') or can_view('deadlines')))) or is_client_of(project_id));
create policy taskhist_scope_restrict on public.task_history as restrictive for select using (can_see_project(project_id) or is_client_of(project_id));
create policy taskhist_super_all on public.task_history for all using (is_super()) with check (is_super());
alter table public.stage_history enable row level security;
create policy client_select_own_history on public.stage_history for select using (is_client_of(project_id));
create policy stagehist_read on public.stage_history for select using ((exists (select 1 from projects p where p.id = stage_history.project_id and p.agency_id = my_agency() and (can_view('projects') or can_view('deadlines')))) or is_client_of(project_id));
create policy stagehist_scope_restrict on public.stage_history as restrictive for select using (can_see_project(project_id) or is_client_of(project_id));
create policy stagehist_super_all on public.stage_history for all using (is_super()) with check (is_super());

create view public.client_projects as
  select id, name, logo, logo_url, service, category, status, mrr, created_at, cl_hidden, client_id, tg_chat_id
    from projects p where client_id = auth.uid();

grant usage on schema public, auth, storage to authenticated, anon;
grant all on all tables in schema public to authenticated;
grant all on all tables in schema storage to authenticated;
alter default privileges in schema public grant all on tables to authenticated;
-- как в Supabase: новые таблицы по умолчанию открыты и anon, со всеми правами (включая TRUNCATE)
alter default privileges in schema public grant all on tables to anon;

-- Таблицы, в которых платформа запоминает загруженные файлы, и подключение
-- Google — как в боевой базе (сверено 2026-12-10), в объёме, нужном очереди
-- копирования на Диск (drive_sync).
create table public.project_briefs (
  project_id uuid primary key, fields jsonb, answers jsonb, updated_at timestamptz default now()
);
create table public.project_documents (
  id uuid primary key default gen_random_uuid(), agency_id uuid, project_id uuid, template_id uuid,
  kind text, number text, title text, google_file_id text, url text, vars jsonb, created_by uuid,
  created_at timestamptz default now(), client_visible boolean default false, shared_at timestamptz,
  storage_path text, mime text, size_bytes bigint
);
create table public.bookings (
  id uuid primary key default gen_random_uuid(), agency_id uuid, project_id uuid, title text, kind text,
  status text, starts_at timestamptz default now(), ends_at timestamptz default now(), created_by uuid,
  created_at timestamptz default now(), attachments jsonb
);
create table public.google_accounts (
  id uuid primary key default gen_random_uuid(), agency_id uuid, status text, access_token text,
  refresh_token text, expires_at timestamptz
);
create table public.google_links (
  id uuid primary key default gen_random_uuid(), agency_id uuid, kind text, entity_type text, entity_id text,
  google_id text, parent_google_id text, meta jsonb, updated_at timestamptz default now(),
  unique (agency_id, entity_type, entity_id, kind)
);
grant all on public.project_briefs, public.project_documents, public.bookings, public.google_accounts, public.google_links to authenticated;
-- размер файла сервис хранилища пишет в metadata (как в боевой базе)
alter table storage.objects add column if not exists metadata jsonb;
alter table storage.objects add column if not exists created_at timestamptz default now();

-- Telegram: настройки уведомлений сотрудника и отметки «напоминание уже ушло» —
-- как в боевой базе (сверено 2026-12-11): правила доступа включены, разрешающих
-- нет, поэтому из браузера таблицу не прочесть и не записать, хоть права и выданы.
alter table public.profiles add column tg_settings jsonb default '{"new_task": true, "deadline_reminder": true}'::jsonb,
  add column tg_username text, add column tg_linked_at timestamptz;
create table public.deadline_reminders (
  id bigserial primary key, entity_type text not null, entity_id uuid not null, milestone text not null,
  due_key text not null, sent_at timestamptz not null default now(),
  unique (entity_type, entity_id, milestone, due_key)
);
alter table public.deadline_reminders enable row level security;
grant all on public.deadline_reminders to anon, authenticated, service_role;

-- как в Supabase: новые функции в public сразу доступны anon и authenticated —
-- миграция обязана снять это сама (revoke), иначе тест должен это увидеть
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;

-- Supabase Vault — в объёме, нужном для секретов вызовов функций из базы:
-- секреты лежат в vault.secrets, читаются через vault.decrypted_secrets (как в бою —
-- только владельцу; anon и authenticated туда доступа нет).
create schema if not exists vault;
create table if not exists vault.secrets (
  id uuid primary key default gen_random_uuid(), name text unique, description text, secret text not null,
  created_at timestamptz default now(), updated_at timestamptz default now());
create or replace view vault.decrypted_secrets as select id, name, description, secret, secret as decrypted_secret, created_at, updated_at from vault.secrets;
create or replace function vault.create_secret(new_secret text, new_name text default null, new_description text default '', new_key_id uuid default null)
returns uuid language sql as $$ insert into vault.secrets (name, description, secret) values (new_name, new_description, new_secret) returning id $$;
create or replace function vault.update_secret(secret_id uuid, new_secret text default null, new_name text default null, new_description text default null, new_key_id uuid default null)
returns void language sql as $$ update vault.secrets set secret = coalesce(new_secret, secret), updated_at = now() where id = secret_id $$;
revoke all on schema vault from public;
-- бронь и её участники — в объёме триггера уведомления (как в боевой базе)
create table if not exists public.booking_members (booking_id uuid, member_id uuid, role text);
-- Агентства — колонки и правила чтения как в боевой базе (сверено 2026-12-11):
-- строку видит каждый, у кого в профиле это агентство (и сотрудник, и клиент).
alter table public.agencies add column if not exists slug text, add column if not exists plan text,
  add column if not exists paid_until date, add column if not exists tg_bot_token text, add column if not exists tg_owner_chat text,
  add column if not exists access_login text, add column if not exists access_pass text, add column if not exists tg_team_code text,
  add column if not exists created_at timestamptz default now();
alter table public.agencies enable row level security;
drop policy if exists agencies_member_read on public.agencies;
create policy agencies_member_read on public.agencies for select using (id = (select my_agency()));
grant all on public.agencies to anon, authenticated, service_role;
-- код привязки командной группы — как в боевой базе (сверено 2026-12-11)
create or replace function public.gen_team_link_code() returns text language plpgsql as $$
declare code text; chars text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; i int;
begin
  loop
    code := 'TEAM-';
    for i in 1..4 loop code := code || substr(chars, floor(random()*length(chars))::int + 1, 1); end loop;
    exit when not exists (select 1 from public.agencies where tg_team_code = code);
  end loop;
  return code;
end $$;
drop policy if exists agencies_owner_update on public.agencies;
create policy agencies_owner_update on public.agencies for update
  using ((id = (select my_agency())) and ((select my_role()) = 'agency_owner')) with check ((id = (select my_agency())) and ((select my_role()) = 'agency_owner'));
alter table public.agencies add column if not exists logo_url text;
drop policy if exists agencies_super_all on public.agencies;
create policy agencies_super_all on public.agencies for all using ((select is_super())) with check ((select is_super()));

-- Google Календарь: почта Google сотрудника, сроки и материалы этапа — как в боевой базе (сверено 2026-12-12)
alter table public.profiles add column if not exists google_email text;
alter table public.project_stages add column if not exists due_date date, add column if not exists due_time text,
  add column if not exists link text, add column if not exists assignee_id uuid, add column if not exists assignees jsonb;
-- Связи с Google: правило чтения и помощник — как в боевой базе до 20261212070000 (сверено 2026-12-12)
create or replace function public.my_agency_id() returns uuid language sql stable security definer set search_path to 'public' as $$
  select agency_id from public.profiles where id = auth.uid() $$;
alter table public.google_links enable row level security;
create policy google_links_read on public.google_links for select to authenticated
  using ((agency_id = (select public.my_agency_id())) or (select public.is_super()));
-- Счётчики интеграций для экрана «Интеграции» — как в боевой базе до 20261212070000 (сверено 2026-12-12)
alter table public.miro_boards add column if not exists agency_id uuid, add column if not exists created_at timestamptz default now();
create or replace view public.integration_objects as
 SELECT a.id AS agency_id,
    COALESCE(g.calendars, 0::bigint)::integer AS calendars,
    COALESCE(g.events, 0::bigint)::integer AS events,
    COALESCE(g.folders, 0::bigint)::integer AS folders,
    COALESCE(g.sheets, 0::bigint)::integer AS sheets,
    COALESCE(m.boards, 0::bigint)::integer AS boards,
    m.last_board_at
   FROM agencies a
     LEFT JOIN ( SELECT google_links.agency_id,
            count(*) FILTER (WHERE google_links.kind = 'calendar'::text) AS calendars,
            count(*) FILTER (WHERE google_links.kind = 'event'::text) AS events,
            count(*) FILTER (WHERE google_links.kind = 'folder'::text) AS folders,
            count(*) FILTER (WHERE google_links.kind = 'sheet'::text) AS sheets
           FROM google_links
          GROUP BY google_links.agency_id) g ON g.agency_id = a.id
     LEFT JOIN ( SELECT miro_boards.agency_id,
            count(*) AS boards,
            max(miro_boards.created_at) AS last_board_at
           FROM miro_boards
          GROUP BY miro_boards.agency_id) m ON m.agency_id = a.id
  WHERE a.id = my_agency_id() OR is_super();
grant select on public.integration_objects to authenticated, anon;
-- Месячные снимки финансов агентства — таблица и правила как в боевой базе до 20261212090000 (сверено 2026-12-12)
create table if not exists public.fin_snapshots (
  id bigserial primary key, agency_id uuid references public.agencies(id) on delete cascade, period date,
  mrr numeric, cost numeric, profit numeric, margin_pct integer, clients integer, hours numeric, meta jsonb,
  created_at timestamptz default now(), updated_at timestamptz default now(), unique (agency_id, period));
alter table public.fin_snapshots enable row level security;
create policy fin_snap_read on public.fin_snapshots for select using ((agency_id = (select public.my_agency())) or (select public.is_super()));
create policy fin_snap_write on public.fin_snapshots for all using (agency_id = (select public.my_agency())) with check (agency_id = (select public.my_agency()));
grant all on public.fin_snapshots to authenticated, anon;
grant usage on sequence public.fin_snapshots_id_seq to authenticated;
-- Операции, планы, счета, закрытые месяцы и настройки финансов — таблицы и правила как в боевой базе до 20261213010000
-- (сверено 2026-12-13; rls_member_projects и rls_scope_all создаёт миграция 20261210200000_rls_fast)
create table if not exists public.fin_ops (
  id uuid primary key default gen_random_uuid(), agency_id uuid references public.agencies(id) on delete cascade,
  op_date date, kind text, amount bigint, account_id uuid, category text, project_id uuid, member_id uuid,
  counterparty text, note text, voided_at timestamptz, plan_id uuid, plan_period date);
alter table public.fin_ops enable row level security;
create policy fin_ops_read on public.fin_ops for select using ((agency_id = (select my_agency())) and (select can_view('finance')));
create policy fin_ops_insert on public.fin_ops for insert with check ((agency_id = (select my_agency())) and (select can_edit('finance')));
create policy fin_ops_update on public.fin_ops for update using ((agency_id = (select my_agency())) and (select can_edit('finance')))
  with check ((agency_id = (select my_agency())) and (select can_edit('finance')));
create policy fin_ops_super_all on public.fin_ops for all using ((select is_super())) with check ((select is_super()));
grant all on public.fin_ops to authenticated, anon;
create table if not exists public.fin_plans (
  id uuid primary key default gen_random_uuid(), agency_id uuid references public.agencies(id) on delete cascade,
  flow text, title text, amount bigint, every text, day_of_month smallint, category text, project_id uuid, member_id uuid,
  counterparty text, archived_at timestamptz);
alter table public.fin_plans enable row level security;
create policy fin_plans_read on public.fin_plans for select using ((agency_id = (select my_agency())) and (select can_view('finance')));
create policy fin_plans_write on public.fin_plans for all using ((agency_id = (select my_agency())) and (select can_edit('finance')))
  with check ((agency_id = (select my_agency())) and (select can_edit('finance')));
create policy fin_plans_super_all on public.fin_plans for all using ((select is_super())) with check ((select is_super()));
grant all on public.fin_plans to authenticated, anon;
create table if not exists public.fin_accounts (
  id uuid primary key default gen_random_uuid(), agency_id uuid references public.agencies(id) on delete cascade,
  name text, kind text, opening_balance bigint default 0, archived_at timestamptz);
alter table public.fin_accounts enable row level security;
create policy fin_accounts_read on public.fin_accounts for select using ((agency_id = (select my_agency())) and (select can_view('finance')));
create policy fin_accounts_write on public.fin_accounts for all using ((agency_id = (select my_agency())) and (select can_edit('finance')))
  with check ((agency_id = (select my_agency())) and (select can_edit('finance')));
create policy fin_accounts_super_all on public.fin_accounts for all using ((select is_super())) with check ((select is_super()));
grant all on public.fin_accounts to authenticated, anon;
create table if not exists public.fin_months (
  id uuid primary key default gen_random_uuid(), agency_id uuid references public.agencies(id) on delete cascade,
  period date, income bigint, expense bigint, rest bigint, distributed jsonb, note text, closed_at timestamptz default now(), undone_at timestamptz);
alter table public.fin_months enable row level security;
create policy fin_months_read on public.fin_months for select using ((agency_id = (select my_agency())) and (select can_view('finance')));
create policy fin_months_insert on public.fin_months for insert with check ((agency_id = (select my_agency())) and (select can_edit('finance')));
create policy fin_months_update on public.fin_months for update using ((agency_id = (select my_agency())) and (select can_edit('finance')))
  with check ((agency_id = (select my_agency())) and (select can_edit('finance')));
create policy fin_months_super_all on public.fin_months for all using ((select is_super())) with check ((select is_super()));
grant all on public.fin_months to authenticated, anon;
-- колонки распределения и отмены — как в боевой базе (сверено 2026-12-13, information_schema)
alter table public.fin_ops add column if not exists owner_id uuid;
alter table public.fin_ops add column if not exists month_close_id uuid;
alter table public.fin_ops add column if not exists void_reason text;
alter table public.fin_ops add column if not exists created_at timestamptz default now();
alter table public.fin_months add column if not exists closed_by uuid;
alter table public.fin_months add column if not exists undone_by uuid;
create table if not exists public.fin_settings (
  agency_id uuid primary key references public.agencies(id) on delete cascade, reserve_pct numeric, owners_pct numeric, charity_pct numeric);
alter table public.fin_settings enable row level security;
create policy fin_settings_read on public.fin_settings for select using ((agency_id = (select my_agency())) and (select can_view('finance')));
create policy fin_settings_write on public.fin_settings for all using ((agency_id = (select my_agency())) and (select can_edit('finance')))
  with check ((agency_id = (select my_agency())) and (select can_edit('finance')));
create policy fin_settings_super_all on public.fin_settings for all using ((select is_super())) with check ((select is_super()));
grant all on public.fin_settings to authenticated, anon;
-- Совладельцы финансов и колонки назначения счетов — как в боевой базе (сверено 2026-12-13), нужны конвертам распределения
alter table public.fin_accounts add column if not exists purpose text;
alter table public.fin_accounts add column if not exists is_reserve boolean default false;
create table if not exists public.fin_owners (
  id uuid primary key default gen_random_uuid(), agency_id uuid references public.agencies(id) on delete cascade,
  name text, share_pct numeric, sort integer default 0, archived_at timestamptz);
alter table public.fin_owners enable row level security;
alter table public.fin_accounts add column if not exists sort integer default 0;
alter table public.fin_accounts add column if not exists created_at timestamptz default now();   -- в боевой базе есть (проверено 2026-12-13): загрузка сортирует sort, created_at
-- колонки как в боевой базе (сверено 2026-12-14): нужны проверкам 20261214010000_fin_checks_sync
alter table public.fin_ops add column if not exists account_to uuid;
alter table public.fin_ops add column if not exists interest bigint not null default 0;
alter table public.fin_settings add column if not exists close_day smallint not null default 1;
alter table public.fin_settings add column if not exists reserve_target_months numeric not null default 3;
-- только в заглушке: тесты до 20261214010000 пишут операции без счёта. В боевой базе счёт обязателен (fin_ops_transfer_shape),
-- поэтому заглушка подставляет счёт-заглушку, а не снимает проверку: правила о переводах и счетах проверяются как в бою.
alter table public.fin_ops alter column account_id set default '00000000-0000-0000-0000-0000000acc00';
-- кто видит совладельцев — как в боевой базе (сверено 2026-12-13): владелец, директор, право «Расчёты с владельцами»
create or replace function public.can_see_owners() returns boolean language sql stable security definer set search_path to 'public' as $$
  select case
    when (select role from profiles where id = auth.uid()) in ('superadmin','agency_owner') then true
    when coalesce((select is_director from profiles where id = auth.uid()), false) then true
    else coalesce(((select permissions from profiles where id = auth.uid()) #>> array['finance','partners'])::boolean, false)
  end $$;
create policy fin_owners_read on public.fin_owners for select using ((agency_id = (select my_agency())) and can_see_owners());
grant all on public.fin_owners to authenticated, anon;
-- колонки и правило записи совладельцев — как в боевой базе (сверено 2026-12-16)
alter table public.fin_owners add column if not exists avatar_url text, add column if not exists member_id uuid,
  add column if not exists role_title text, add column if not exists color text;
create policy fin_owners_write on public.fin_owners for all
  using ((agency_id = (select my_agency())) and can_see_owners() and (select can_edit('finance')))
  with check ((agency_id = (select my_agency())) and can_see_owners() and (select can_edit('finance')));
-- фото сотрудника — как в боевой базе (сверено 2026-12-16)
alter table public.profiles add column if not exists avatar_url text;
alter table public.profiles add column if not exists role_title text, add column if not exists color text;
-- баннеры — как в боевой базе (сверено 2026-12-16): инструменты агентства и баннер Telegram агентства
create table if not exists public.tools (id uuid primary key default gen_random_uuid(), agency_id uuid references public.agencies(id), name text, banner text);
alter table public.agencies add column if not exists tg_banner_url text;
-- таблицы бота (tg-webhook, tg-client) — как в боевой базе (сверено 2026-12-13): RLS включён, политик нет,
-- права anon и authenticated — по умолчанию Supabase (все), пишет и читает только ключ службы
create table if not exists public.bot_messages (
  id bigserial primary key, tg_id text not null, profile_id uuid references public.profiles(id) on delete cascade, role text not null, content text not null,
  meta jsonb, created_at timestamptz not null default now());
create table if not exists public.bot_user_memory (
  tg_id text primary key, profile_id uuid references public.profiles(id) on delete cascade, profile jsonb not null default '{}'::jsonb, summary text,
  last_update timestamptz not null default now(), msg_count integer not null default 0);
-- хранилище файлов задач: правила как в боевой базе до миграции 20261214140000 (сверено 2026-12-14) — первая папка = агентство профиля
create policy taskfiles_select on storage.objects for select using ((bucket_id = 'task-files') and ((storage.foldername(name))[1] = (select p.agency_id::text from public.profiles p where p.id = auth.uid())));
create policy taskfiles_insert on storage.objects for insert with check ((bucket_id = 'task-files') and ((storage.foldername(name))[1] = (select p.agency_id::text from public.profiles p where p.id = auth.uid())));
-- журнал времени (как в боевой базе, сверено 2026-12-14; правила чтения задач проектов здесь не нужны)
create table if not exists public.time_logs (id uuid primary key default gen_random_uuid(), project_id uuid, task_id uuid, member_id uuid,
  kind text not null default 'work', seconds integer not null, started_at timestamptz, logged_at timestamptz not null default now());
alter table public.time_logs enable row level security;
create policy time_logs_agency_insert on public.time_logs for insert with check (exists (select 1 from public.projects p where p.id = time_logs.project_id and p.agency_id = (select public.my_agency())));
create policy time_logs_agency_read on public.time_logs for select using (exists (select 1 from public.projects p where p.id = time_logs.project_id and p.agency_id = (select public.my_agency())));
create policy time_logs_super_all on public.time_logs for all using ((select public.is_super()));
-- как в боевой базе (сверено 2026-12-14): «только свои проекты» — и для журнала; функции заменит 20261210200000_rls_fast
create or replace function public.rls_scope_all() returns boolean language sql stable as $$ select true $$;
create or replace function public.rls_member_projects() returns uuid[] language sql stable as $$ select '{}'::uuid[] $$;
create policy timelogs_scope_restrict on public.time_logs as restrictive for select using (((select public.rls_scope_all()) or coalesce((project_id = any (((select public.rls_member_projects()))::uuid[])), false)));
grant all on public.time_logs to authenticated;
-- журнал отправок в Telegram: как в боевой базе — пишет служба, читает агентство по политике tg_outbox_read
create table if not exists public.telegram_outbox (id uuid primary key default gen_random_uuid(), project_id uuid, agency_id uuid, chat_id text,
  event_type text, payload jsonb, status text, attempts int, last_error text, sent_at timestamptz, created_at timestamptz not null default now());
alter table public.telegram_outbox enable row level security;
create policy tg_outbox_read on public.telegram_outbox for select using ((agency_id = (select public.my_agency())) or (select public.is_super()));
grant select on public.telegram_outbox to authenticated, anon;
create table if not exists public.tg_last_answer (chat_id text primary key, text text, created_at timestamptz not null default now());
alter table public.bot_messages enable row level security;
alter table public.bot_user_memory enable row level security;
alter table public.tg_last_answer enable row level security;
grant all on public.bot_messages, public.bot_user_memory, public.tg_last_answer to authenticated, anon;
-- KPI — как в боевой базе (сверено 2026-12-13): таблицы в нужном объёме, RLS и правила записи «владелец или
-- выданное право» — до миграции 20261213100000_kpi_directors
create table if not exists public.kpi_periods (
  id uuid primary key default gen_random_uuid(), agency_id uuid not null, name text not null, kind text not null,
  start_date date not null, end_date date not null, status text not null default 'planning', created_by uuid,
  -- в бою: kpi_periods_kind_check, kpi_periods_status_check
  check (kind in ('week', 'month', 'quarter', 'custom')), check (status in ('planning', 'active', 'closed')),
  created_at timestamptz not null default now(), closed_at timestamptz, closed_by uuid);
create table if not exists public.kpi_permissions (
  id uuid primary key default gen_random_uuid(), agency_id uuid not null, member_id uuid not null, scope_kind text, scope_id uuid,
  actions jsonb not null default '{"edit_risks": false, "set_target": false, "close_period": false}'::jsonb, granted_by uuid,
  created_at timestamptz not null default now(), unique (agency_id, member_id, scope_kind, scope_id));
create table if not exists public.kpi_targets (
  id uuid primary key default gen_random_uuid(), agency_id uuid not null, period_id uuid not null references public.kpi_periods(id) on delete cascade,
  scope_kind text not null, scope_id uuid, metric_key text not null, target numeric, direction text not null default 'up', set_by uuid,
  updated_at timestamptz not null default now());
create table if not exists public.kpi_risks (
  id uuid primary key default gen_random_uuid(), agency_id uuid not null, period_id uuid references public.kpi_periods(id) on delete cascade,
  scope_kind text not null, scope_id uuid, source text not null default 'manual', title text not null, owner_id uuid,
  status text not null default 'open', created_by uuid, created_at timestamptz not null default now());
create table if not exists public.kpi_snapshots (
  id bigserial primary key, agency_id uuid not null, scope_kind text not null, scope_id uuid, metric_key text not null, value numeric,
  sample_size integer not null default 0, taken_at timestamptz not null default now());
create table if not exists public.kpi_alerts (
  id uuid primary key default gen_random_uuid(), agency_id uuid not null, fingerprint text not null, scope_kind text not null, scope_id uuid,
  kind text not null, message text not null, first_seen_at timestamptz not null default now(), last_seen_at timestamptz not null default now(),
  resolved_at timestamptz, acknowledged_by uuid, acknowledged_at timestamptz, unique (agency_id, fingerprint));
alter table public.kpi_periods enable row level security;
alter table public.kpi_permissions enable row level security;
alter table public.kpi_targets enable row level security;
alter table public.kpi_risks enable row level security;
alter table public.kpi_snapshots enable row level security;
alter table public.kpi_alerts enable row level security;
grant select, insert, update, delete on public.kpi_periods, public.kpi_permissions, public.kpi_targets, public.kpi_risks,
  public.kpi_snapshots, public.kpi_alerts to authenticated, anon;
grant usage on sequence public.kpi_snapshots_id_seq to authenticated, anon;
create policy kper_read on public.kpi_periods for select using ((agency_id = (select my_agency())) or (select is_super()));
create policy kper_write on public.kpi_periods for all using ((agency_id = (select my_agency())) and (((select my_role()) = 'agency_owner')
  or exists (select 1 from kpi_permissions p where p.agency_id = (select my_agency()) and p.member_id = (select auth.uid())
    and (p.scope_kind is null or p.scope_kind = 'agency') and (p.actions ->> 'close_period')::boolean = true)))
  with check (agency_id = (select my_agency()));
create policy kperm_read on public.kpi_permissions for select using (((agency_id = (select my_agency())) and (((select my_role()) = 'agency_owner')
  or (member_id = (select auth.uid())))) or (select is_super()));
create policy kperm_write on public.kpi_permissions for all using ((agency_id = (select my_agency())) and ((select my_role()) = 'agency_owner'))
  with check ((agency_id = (select my_agency())) and ((select my_role()) = 'agency_owner'));
create policy ktgt_read on public.kpi_targets for select using ((agency_id = (select my_agency())) or (select is_super()));
create policy ktgt_write on public.kpi_targets for all using ((agency_id = (select my_agency())) and (((select my_role()) = 'agency_owner')
  or exists (select 1 from kpi_permissions p where p.agency_id = (select my_agency()) and p.member_id = (select auth.uid())
    and (p.scope_kind is null or p.scope_kind = kpi_targets.scope_kind) and (p.scope_id is null or p.scope_id = kpi_targets.scope_id)
    and (p.actions ->> 'set_target')::boolean = true)
  or (scope_kind = 'project' and exists (select 1 from projects pr where pr.id = kpi_targets.scope_id and pr.agency_id = (select my_agency())
    and (pr.lead_id = (select auth.uid()) or pr.leads @> to_jsonb(((select auth.uid()))::text))))))
  with check (agency_id = (select my_agency()));
create policy krisk_read on public.kpi_risks for select using ((agency_id = (select my_agency())) or (select is_super()));
create policy krisk_write on public.kpi_risks for all using ((agency_id = (select my_agency())) and (((select my_role()) = 'agency_owner')
  or (owner_id = (select auth.uid()))
  or exists (select 1 from kpi_permissions p where p.agency_id = (select my_agency()) and p.member_id = (select auth.uid())
    and (p.scope_kind is null or p.scope_kind = kpi_risks.scope_kind) and (p.scope_id is null or p.scope_id = kpi_risks.scope_id)
    and (p.actions ->> 'edit_risks')::boolean = true)
  or (scope_kind = 'project' and exists (select 1 from projects pr where pr.id = kpi_risks.scope_id and pr.agency_id = (select my_agency())
    and (pr.lead_id = (select auth.uid()) or pr.leads @> to_jsonb(((select auth.uid()))::text))))))
  with check (agency_id = (select my_agency()));
create policy ksnap_read on public.kpi_snapshots for select using ((agency_id = (select my_agency())) or (select is_super()));
create policy ksnap_write on public.kpi_snapshots for all using ((agency_id = (select my_agency())) and ((select my_role()) = 'agency_owner'))
  with check (agency_id = (select my_agency()));
create policy kalert_read on public.kpi_alerts for select using ((agency_id = (select my_agency())) or (select is_super()));
create policy kalert_write on public.kpi_alerts for all using ((agency_id = (select my_agency())) and ((select my_role()) = 'agency_owner'))
  with check (agency_id = (select my_agency()));

-- ─── Согласование материалов клиентом (task_approvals) — как в боевой базе, сверено 2026-12-16 ───
-- Таблица заведена в боевой базе без миграции; здесь — форма, триггеры tappr_guard и tappr_apply
-- (решение клиента закрывает задачу или возвращает её в работу). Журнал событий (ev_approval) не нужен тестам.
create table public.task_approvals (
  id uuid primary key default gen_random_uuid(), project_id uuid not null, task_id uuid, stage_name text,
  title text not null default 'Материал', note text, items jsonb not null default '[]'::jsonb,
  status text not null default 'pending', comment text, round integer not null default 1,
  sent_by uuid, sent_at timestamptz not null default now(), decided_by uuid, decided_at timestamptz, task_assignee uuid
);
alter table public.task_approvals enable row level security;
grant select, insert, update, delete on public.task_approvals to authenticated, service_role;
create or replace function public.tappr_guard() returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if is_client_of(new.project_id) then
    new.project_id := old.project_id; new.task_id := old.task_id;
    new.stage_name := old.stage_name; new.title := old.title; new.note := old.note;
    new.items := old.items; new.round := old.round;
    new.sent_by := old.sent_by; new.sent_at := old.sent_at;
  end if;
  if new.status is distinct from old.status and new.status in ('approved','changes') then
    if new.decided_at is null or new.decided_at = old.decided_at then new.decided_at := now(); end if;
    if new.decided_by is null then new.decided_by := auth.uid(); end if;
    if new.task_id is not null then
      new.task_assignee := coalesce((select assignee_id from public.project_tasks where id = new.task_id), new.task_assignee);
    end if;
  end if;
  return new;
end $$;
create or replace function public.tappr_apply() returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v_add bigint;
begin
  if new.task_id is null or new.status is not distinct from old.status then return new; end if;
  if new.status not in ('approved','changes') then return new; end if;
  select coalesce(review_spent,0) + case when review_started is not null
           then greatest(0, extract(epoch from (now() - review_started))::bigint) else 0 end
    into v_add from public.project_tasks where id = new.task_id;
  update public.project_tasks
     set status = case when new.status = 'approved' then 'done' else 'active' end,
         review_spent = coalesce(v_add, review_spent),
         review_started = null, timer_started = null,
         review_kind = null, review_by = null
   where id = new.task_id and status = 'review';
  return new;
end $$;
-- политики — как в боевой базе (сверено 2026-12-16); rls_client_projects — как в бою (её же создаёт 20261210200000_rls_fast)
create or replace function public.rls_client_projects() returns uuid[] language sql stable security definer set search_path to 'public' as $$
  select coalesce(array_agg(p.id), '{}'::uuid[]) from public.projects p where p.client_id = auth.uid() $$;
create policy tappr_super_all on public.task_approvals for all using ((select is_super())) with check ((select is_super()));
create policy tappr_team_write on public.task_approvals for all
  using (exists (select 1 from projects p where p.id = task_approvals.project_id and p.agency_id = (select my_agency()) and (select can_edit('projects'))))
  with check (exists (select 1 from projects p where p.id = task_approvals.project_id and p.agency_id = (select my_agency()) and (select can_edit('projects'))));
create policy tappr_send on public.task_approvals for insert
  with check ((exists (select 1 from projects p where p.id = task_approvals.project_id and p.agency_id = (select my_agency())
    and ((select can_view('projects')) or (select can_edit('projects'))))) and ((sent_by is null) or (sent_by = (select auth.uid()))));
create policy tappr_read on public.task_approvals for select
  using ((exists (select 1 from projects p where p.id = task_approvals.project_id and p.agency_id = (select my_agency()) and (select can_view('projects'))))
    or coalesce(project_id = any ((select rls_client_projects())::uuid[]), false));
-- Так, с ошибкой, правило лежало в боевой базе до 20261226080000: без «as restrictive» оно не сужает
-- доступ, а добавляет его. Чинит и проверяет миграция approvals_scope.
create policy tappr_scope_restrict on public.task_approvals for select
  using ((select public.rls_scope_all()) or coalesce(project_id in (select pm.project_id from public.project_members pm where pm.member_id = auth.uid()), false));
create policy tappr_client_decide on public.task_approvals for update
  using (coalesce(project_id = any ((select rls_client_projects())::uuid[]), false))
  with check (coalesce(project_id = any ((select rls_client_projects())::uuid[]), false));
create policy tappr_own_update on public.task_approvals for update using (sent_by = (select auth.uid())) with check (sent_by = (select auth.uid()));
create trigger trg_tappr_guard before update on public.task_approvals for each row execute function public.tappr_guard();
create trigger trg_tappr_apply after update on public.task_approvals for each row execute function public.tappr_apply();
-- ─── Биллинг — как в боевой базе (сверено 2026-12-19): тарифы, заказы бота, коды оплаты из кабинета ───
alter table public.projects add column if not exists status text;
alter table public.projects add column if not exists kanban jsonb;   -- настройки доски проекта (pkCfgSave в index.html)
alter table public.agencies add column if not exists owner_name text, add column if not exists status text;
create or replace function public.project_is_active(p_status text) returns boolean language sql immutable parallel safe
  set search_path to 'pg_catalog', 'public' as $$ select coalesce($1,'') not in ('done','archived','closed') $$;
-- настройки платформы (карта для оплаты и др.): как в боевой базе 2026-12-19 — одна строка id=1
create table if not exists public.platform_settings (id smallint primary key default 1, data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now());
alter table public.platform_settings enable row level security;
drop policy if exists ps_read on public.platform_settings;
create policy ps_read on public.platform_settings for select to authenticated using (true);
grant select on public.platform_settings to authenticated;
insert into public.platform_settings (id, data) values (1, '{"pay_card":"8600 1234 5678 9012"}') on conflict (id) do nothing;

create table if not exists public.tariffs (id uuid primary key default gen_random_uuid(), key text not null unique, name text not null,
  price bigint, per text default 'мес', popular boolean default false, features jsonb not null default '[]'::jsonb, sort integer default 0,
  limits jsonb not null default '{}'::jsonb, annual_price bigint, annual_savings_pct integer, quarterly_price bigint, quarterly_bonus_months integer default 1);
alter table public.tariffs enable row level security;
create policy tariffs_public_read on public.tariffs for select to anon, authenticated using (sort < 99);
create policy tariffs_super_write on public.tariffs for all using ((select is_super())) with check ((select is_super()));
grant all on public.tariffs to anon, authenticated;
create table if not exists public.orders (id uuid primary key default gen_random_uuid(), tg_chat_id bigint not null, tg_user_id bigint, tg_username text,
  tariff_key text not null, tariff_name text, base_amount numeric not null, amount numeric not null, tail integer not null, ag_name text, ag_slug text,
  owner_name text, owner_phone text, status text not null default 'pending', agency_id uuid, confirmed_by text, confirmed_at timestamptz, reject_reason text,
  expires_at timestamptz not null, created_at timestamptz default now(), updated_at timestamptz default now(), renew_agency_id uuid, pay_intent_id uuid);
alter table public.orders enable row level security;
create policy orders_super_all on public.orders for all using ((select is_super())) with check ((select is_super()));
-- сессии бота оплаты (анкета, выбранный тариф, срок и сумма): как в боевой базе 2026-12-21 — только суперадмин
create table if not exists public.tg_sessions (chat_id bigint primary key, step text, data jsonb default '{}'::jsonb, order_id uuid,
  updated_at timestamptz default now());
alter table public.tg_sessions enable row level security;
drop policy if exists tg_sessions_super_all on public.tg_sessions;
create policy tg_sessions_super_all on public.tg_sessions for all using ((select is_super())) with check ((select is_super()));
grant all on public.tg_sessions to anon, authenticated;
grant all on public.orders to anon, authenticated;
create table if not exists public.pay_intents (id uuid primary key default gen_random_uuid(), code text not null unique, agency_id uuid not null,
  kind text not null check (kind in ('renew','upgrade','downgrade')), from_tariff_key text, target_tariff_key text, amount_expected numeric,
  months integer not null default 1, status text not null default 'created' check (status in ('created','claimed','paid','expired','cancelled')),
  order_id uuid, created_by uuid, claimed_at timestamptz, paid_at timestamptz, meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(), expires_at timestamptz not null default (now() + interval '24 hours'));
alter table public.pay_intents enable row level security;
create table if not exists public.payment_receipts (id uuid primary key default gen_random_uuid(), order_id uuid, receipt_no text, amount numeric,
  paid_at timestamptz, card_last4 text, provider text, tg_file_id text, raw jsonb, checks jsonb, verdict text, created_at timestamptz default now());
create or replace function public.can_manage_billing() returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.archived_at is null and p.agency_id = public.my_agency()
    and (p.role::text = 'agency_owner' or (p.role::text = 'member' and (coalesce(p.is_director, false)
      or coalesce((p.permissions #>> '{billing,view}')::boolean, false))))) $$;
create policy pay_intents_agency_read on public.pay_intents for select using ((agency_id = (select my_agency())) or (select is_super()));
create policy pay_intents_agency_insert on public.pay_intents for insert with check ((agency_id = (select my_agency())) and can_manage_billing());
create policy pay_intents_agency_cancel on public.pay_intents for update
  using ((agency_id = (select my_agency())) and can_manage_billing() and status = 'created')
  with check ((agency_id = (select my_agency())) and status = any (array['created','cancelled']));
create policy pay_intents_super_all on public.pay_intents for all using ((select is_super())) with check ((select is_super()));
grant all on public.pay_intents to anon, authenticated;
create or replace function public.validate_billing_change(p_agency_id uuid, p_kind text, p_target_tariff_key text) returns void
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare v_cur_plan text; v_cur_limit int; v_cur_is_unlim boolean; v_tgt_limit int; v_tgt_is_unlim boolean; v_active int; v_tgt_exists boolean;
begin
  if p_agency_id is null then raise exception 'BILLING_INVALID: agency_id null' using errcode='check_violation'; end if;
  if p_kind is null or p_kind not in ('renew','upgrade','downgrade') then raise exception 'BILLING_INVALID: kind must be renew|upgrade|downgrade, got %', p_kind using errcode='check_violation'; end if;
  if p_target_tariff_key is null then raise exception 'BILLING_INVALID: target_tariff_key null' using errcode='check_violation'; end if;
  select a.plan into v_cur_plan from public.agencies a where a.id = p_agency_id;
  if v_cur_plan is null then raise exception 'BILLING_INVALID: agency % has no plan', p_agency_id using errcode='check_violation'; end if;
  select nullif(t.limits->>'projects','')::int, (t.limits->>'projects') is null or (t.limits->>'projects')='' or (t.limits->>'projects')::int <= 0
    into v_cur_limit, v_cur_is_unlim from public.tariffs t where t.key = v_cur_plan;
  select exists(select 1 from public.tariffs t where t.key = p_target_tariff_key) into v_tgt_exists;
  if not v_tgt_exists then raise exception 'BILLING_INVALID: target tariff % not found', p_target_tariff_key using errcode='check_violation'; end if;
  select nullif(t.limits->>'projects','')::int, (t.limits->>'projects') is null or (t.limits->>'projects')='' or (t.limits->>'projects')::int <= 0
    into v_tgt_limit, v_tgt_is_unlim from public.tariffs t where t.key = p_target_tariff_key;
  if p_kind = 'renew' then
    if p_target_tariff_key <> v_cur_plan then raise exception 'BILLING_RENEW_TARIFF_MISMATCH: продление возможно только на текущем тарифе (%), выбран %', v_cur_plan, p_target_tariff_key using errcode='check_violation'; end if;
    return;
  end if;
  if p_target_tariff_key = v_cur_plan then raise exception 'BILLING_SAME_TARIFF: тариф уже %; для продления используйте kind=renew', v_cur_plan using errcode='check_violation'; end if;
  if p_kind = 'upgrade' then
    if not v_tgt_is_unlim and not v_cur_is_unlim and v_tgt_limit <= v_cur_limit then raise exception 'BILLING_NOT_UPGRADE: тариф % не больше текущего', p_target_tariff_key using errcode='check_violation'; end if;
    if v_cur_is_unlim and not v_tgt_is_unlim then raise exception 'BILLING_NOT_UPGRADE: это downgrade' using errcode='check_violation'; end if;
    return;
  end if;
  if v_tgt_is_unlim then raise exception 'BILLING_NOT_DOWNGRADE: target % безлимитный — это upgrade', p_target_tariff_key using errcode='check_violation'; end if;
  if not v_cur_is_unlim and v_tgt_limit >= v_cur_limit then raise exception 'BILLING_NOT_DOWNGRADE: тариф % не меньше текущего', p_target_tariff_key using errcode='check_violation'; end if;
  select count(*) into v_active from public.projects p where p.agency_id = p_agency_id and public.project_is_active(p.status);
  if v_active > v_tgt_limit then raise exception 'BILLING_DOWNGRADE_LIMIT: активных проектов % — превышает лимит тарифа % (%)', v_active, p_target_tariff_key, v_tgt_limit using errcode='check_violation'; end if;
end $$;
create or replace function public.trg_pay_intents_validate() returns trigger language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
begin perform public.validate_billing_change(NEW.agency_id, NEW.kind, NEW.target_tariff_key); return NEW; end $$;
create trigger trg_pay_intents_validate before insert on public.pay_intents for each row execute function public.trg_pay_intents_validate();
create or replace function public.expire_orders() returns void language sql security definer set search_path to 'public', 'pg_temp' as $$
  update public.orders set status = 'expired', updated_at = now() where status = 'pending' and expires_at < now() $$;
create or replace function public.next_pay_amount(p_base numeric) returns table(amount numeric, tail integer)
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare t int; a numeric; i int := 0;
begin
  perform public.expire_orders();
  loop
    i := i + 1;
    if i > 200 then raise exception 'нет свободных сумм для базы % — слишком много активных заявок', p_base; end if;
    t := 1 + floor(random() * 999)::int; a := p_base + t;
    perform 1 from public.orders o where o.amount = a and o.status in ('pending','receipt');
    if not found then amount := a; tail := t; return next; return; end if;
  end loop;
end $$;
create or replace function public.billing_classify(p_agency_id uuid, p_target_tariff_key text) returns text
language plpgsql stable security definer set search_path to 'public', 'pg_temp' as $$
declare v_cur_plan text; v_cur_limit int; v_cur_is_unlim boolean; v_tgt_limit int; v_tgt_is_unlim boolean;
begin
  select a.plan into v_cur_plan from public.agencies a where a.id = p_agency_id;
  if v_cur_plan is null then return 'invalid'; end if;
  if p_target_tariff_key is null then return 'invalid'; end if;
  if v_cur_plan = p_target_tariff_key then return 'renew'; end if;
  select nullif(t.limits->>'projects','')::int, (t.limits->>'projects') is null or (t.limits->>'projects')='' or (t.limits->>'projects')::int <= 0
    into v_cur_limit, v_cur_is_unlim from public.tariffs t where t.key = v_cur_plan;
  select nullif(t.limits->>'projects','')::int, (t.limits->>'projects') is null or (t.limits->>'projects')='' or (t.limits->>'projects')::int <= 0
    into v_tgt_limit, v_tgt_is_unlim from public.tariffs t where t.key = p_target_tariff_key;
  if v_tgt_is_unlim and not v_cur_is_unlim then return 'upgrade'; end if;
  if v_cur_is_unlim and not v_tgt_is_unlim then return 'downgrade'; end if;
  if v_cur_is_unlim and v_tgt_is_unlim then return 'renew'; end if;
  if v_tgt_limit > v_cur_limit then return 'upgrade'; end if;
  if v_tgt_limit < v_cur_limit then return 'downgrade'; end if;
  return 'renew';
end $$;

-- Модуль «Рост» и окно активности (миграция 20261222160000_admin_growth): колонки как в боевой базе (сверено 2026-12-22)
alter table public.agencies add column if not exists is_own boolean default false, add column if not exists vertical text,
  add column if not exists accent text;
alter table public.profiles add column if not exists created_at timestamptz default now(),
  add column if not exists last_seen_at timestamptz;

-- ── Служебные функции (миграция 20261222190000_service_only_functions) ──
-- subscription_sweep — тело как в боевой базе (tg_owner_chat в заглушке text, отсюда ::bigint); seed_academy_guides — с одним гайдом вместо academy_guides().
alter table public.tools add column if not exists category text, add column if not exists kind text,
  add column if not exists url text, add column if not exists created_at timestamptz default now();
create or replace function public.subscription_sweep(p_grace integer default 3)
returns table(agency_id uuid, chat_id bigint, kind text, days integer, paid_until date, threshold text)
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
begin
  update public.agencies a set status = 'suspended'
   where a.paid_until is not null and a.status <> 'suspended' and a.paid_until + p_grace < current_date;
  return query
  select a.id, a.tg_owner_chat::bigint,
    (case when (a.paid_until - current_date) > 0 then 'soon' when (a.paid_until - current_date) = 0 then 'today' else 'grace' end)::text,
    (a.paid_until - current_date)::int, a.paid_until,
    (case (a.paid_until - current_date) when 7 then 'D-7' when 3 then 'D-3' when 1 then 'D-1' when 0 then 'D0'
      else 'G' || (current_date - a.paid_until)::text end)::text
  from public.agencies a
  where a.paid_until is not null and a.tg_owner_chat is not null and a.status <> 'suspended'
    and ((a.paid_until - current_date) in (7, 3, 1, 0) or ((a.paid_until - current_date) between (-p_grace) and -1));
end $$;
create or replace function public.seed_academy_guides(p_agency uuid) returns integer
language plpgsql security definer set search_path to 'public' as $$
declare n int;
begin
  insert into public.tools (agency_id, category, name, kind, url)
  select p_agency, 'Академия', 'Старт', 'Гайд', '/guides/start.html'
  where not exists (select 1 from public.tools t where t.agency_id = p_agency and t.url = '/guides/start.html');
  get diagnostics n = row_count;
  return n;
end $$;

-- Цвет сотрудника (в боевой базе — колонка profiles.color).
alter table public.profiles add column if not exists color text;

-- Оплата подписки: колонки и формула срока как в боевой базе (сверено 2026-12-23).
alter table public.orders add column if not exists currency text not null default 'UZS', add column if not exists country text, add column if not exists months smallint not null default 1;
alter table public.pay_intents add column if not exists currency text not null default 'UZS';
create or replace function public.billing_apply_payment(p_agency_id uuid, p_target_tariff_key text default null, p_months integer default 1)
returns table(plan text, paid_until date, prev_plan text, prev_paid_until date, plan_changed boolean, days_dropped integer, months_applied integer, warn text)
language plpgsql security definer set search_path to 'public' as $$
declare v_prev_plan text; v_prev_until date; v_target text; v_months int; v_base date; v_new date; v_changed boolean; v_warn text := null; v_today date := current_date;
begin
  select a.plan, a.paid_until into v_prev_plan, v_prev_until from agencies a where a.id = p_agency_id for update;
  if not found then raise exception 'BILLING_AGENCY_NOT_FOUND: %', p_agency_id; end if;
  v_months := greatest(1, least(12, coalesce(p_months, 1))); v_target := nullif(btrim(coalesce(p_target_tariff_key, '')), '');
  if v_target is null then v_target := v_prev_plan; end if;
  if v_target is distinct from v_prev_plan and not exists (select 1 from tariffs t where t.key = v_target) then v_warn := 'UNKNOWN_TARIFF_KEY:' || v_target; v_target := v_prev_plan; end if;
  v_changed := (v_target is distinct from v_prev_plan);
  if v_changed then v_base := v_today; else v_base := greatest(v_today, coalesce(v_prev_until, v_today)); end if;
  v_new := v_base + (v_months * 30);
  update agencies set plan = v_target, paid_until = v_new, status = 'active' where id = p_agency_id;
  plan := v_target; paid_until := v_new; prev_plan := v_prev_plan; prev_paid_until := v_prev_until; plan_changed := v_changed;
  days_dropped := case when v_changed and v_prev_until is not null and v_prev_until > v_today then (v_prev_until - v_today) else 0 end; months_applied := v_months; warn := v_warn;
  return next;
end $$;

-- Учётные записи Supabase Auth — в объёме, нужном входу из Telegram (миграция 20261225020000_tg_login).
create table if not exists auth.users (id uuid primary key, email text, encrypted_password text, banned_until timestamptz);
-- Открытые сессии: увольнение их сбрасывает (миграция 20261229090000_archived_no_access).
create table if not exists auth.sessions (id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade);
-- Хранилище файлов брифов — как в боевой базе до 20261229100000: открыто всем.
insert into storage.buckets (id, name, public) values ('brief-files', 'brief-files', true) on conflict (id) do nothing;
create policy brief_files_read on storage.objects for select using (bucket_id = 'brief-files');
create policy brief_files_insert on storage.objects for insert with check (bucket_id = 'brief-files');

-- ─── Реклама: кабинеты, факты по дням, загрузки — как в боевой базе, сверено 2026-12-26 ───
-- Правила вместе с их ошибками: ad_accounts_scope без «as restrictive», клиент читает сырые факты.
create table public.ad_accounts (
  id uuid primary key default gen_random_uuid(), project_id uuid not null references public.projects(id) on delete cascade,
  provider text not null default 'manual' check (provider in ('meta','google','yandex','tiktok','telegram','manual')),
  external_id text, name text not null, currency text not null default 'UZS', tz text not null default 'Asia/Tashkent',
  status text not null default 'active' check (status in ('active','paused','error')), client_visible boolean not null default true,
  created_by uuid references public.profiles(id), created_at timestamptz not null default now(),
  last_fact_at date, last_sync_at timestamptz, last_error text);
create table public.ad_facts_daily (
  account_id uuid not null references public.ad_accounts(id) on delete cascade,
  level text not null default 'campaign' check (level in ('account','campaign','adset','ad')),
  entity_key text not null default '-', entity_name text, date date not null, spend numeric not null default 0,
  impressions bigint not null default 0, clicks bigint not null default 0, reach bigint, results numeric, result_type text,
  revenue numeric, raw jsonb, source text not null default 'import' check (source in ('api','import','manual')),
  synced_at timestamptz not null default now(), primary key (account_id, level, entity_key, date));
create table public.ad_imports (
  id uuid primary key default gen_random_uuid(), account_id uuid not null references public.ad_accounts(id) on delete cascade,
  file_name text, rows_total int not null default 0, rows_written int not null default 0, date_from date, date_to date,
  mapping jsonb, created_by uuid references public.profiles(id), created_at timestamptz not null default now());
alter table public.ad_accounts enable row level security;
alter table public.ad_facts_daily enable row level security;
alter table public.ad_imports enable row level security;
grant select, insert, update, delete on public.ad_accounts, public.ad_facts_daily, public.ad_imports to anon, authenticated, service_role;
create policy ad_accounts_super on public.ad_accounts for all using ((select is_super())) with check ((select is_super()));
create policy ad_accounts_read on public.ad_accounts for select using (
  (exists (select 1 from projects p where p.id = ad_accounts.project_id and p.agency_id = (select my_agency()) and (select can_view('projects'))))
  or (client_visible and coalesce(is_client_of(project_id), false) and not cl_module_hidden(project_id, 'ads')));
create policy ad_accounts_scope on public.ad_accounts for select using (
  (select public.rls_scope_all()) or coalesce(project_id in (select pm.project_id from public.project_members pm where pm.member_id = auth.uid()), false));
create policy ad_accounts_write on public.ad_accounts for all
  using (exists (select 1 from projects p where p.id = ad_accounts.project_id and p.agency_id = (select my_agency()) and (select can_edit('projects'))))
  with check (exists (select 1 from projects p where p.id = ad_accounts.project_id and p.agency_id = (select my_agency()) and (select can_edit('projects'))));
create policy ad_facts_super on public.ad_facts_daily for all using ((select is_super())) with check ((select is_super()));
create policy ad_facts_read on public.ad_facts_daily for select using (exists (
  select 1 from ad_accounts a join projects p on p.id = a.project_id where a.id = ad_facts_daily.account_id
    and ((p.agency_id = (select my_agency()) and (select can_view('projects')))
      or (a.client_visible and coalesce(is_client_of(p.id), false) and not cl_module_hidden(p.id, 'ads')))));
create policy ad_facts_write on public.ad_facts_daily for all
  using (exists (select 1 from ad_accounts a join projects p on p.id = a.project_id where a.id = ad_facts_daily.account_id and p.agency_id = (select my_agency()) and (select can_edit('projects'))))
  with check (exists (select 1 from ad_accounts a join projects p on p.id = a.project_id where a.id = ad_facts_daily.account_id and p.agency_id = (select my_agency()) and (select can_edit('projects'))));
create policy ad_imports_super on public.ad_imports for all using ((select is_super())) with check ((select is_super()));
create policy ad_imports_rw on public.ad_imports for all
  using (exists (select 1 from ad_accounts a join projects p on p.id = a.project_id where a.id = ad_imports.account_id and p.agency_id = (select my_agency()) and (select can_view('projects'))))
  with check (exists (select 1 from ad_accounts a join projects p on p.id = a.project_id where a.id = ad_imports.account_id and p.agency_id = (select my_agency()) and (select can_edit('projects'))));
-- расписание: поля формы записи (как в боевой базе) — их пишет bot_draft_commit
alter table public.bookings add column if not exists all_day boolean not null default false, add column if not exists location text, add column if not exists note text;
grant all on public.booking_members to authenticated;

-- Настройки проекта меняет только владелец — охрана из боевой базы (сверено 2026-12-29): на неё опирается 20261229200000_kpi_ltv.
-- Одно отличие: без входа (auth.uid() пуст) здесь можно — так тесты готовят данные. В боевой базе запрещено и это.
alter table public.projects add column if not exists category text, add column if not exists service text, add column if not exists tariff text, add column if not exists status text;
create or replace function public.guard_project_settings() returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if auth.uid() is null or is_super() or my_role() = 'agency_owner' then return new; end if;
  if new.name is distinct from old.name or new.category is distinct from old.category or new.service is distinct from old.service
     or new.tariff is distinct from old.tariff or new.lead_id is distinct from old.lead_id or new.status is distinct from old.status then
    raise exception 'project settings can be changed only by agency owner';
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_project_settings on public.projects;
create trigger trg_guard_project_settings before update on public.projects for each row execute function public.guard_project_settings();

-- Договор и прошлые циклы проекта (сверено с боевой базой 2026-12-29)
alter table public.projects add column if not exists closed_at timestamptz;
create table if not exists public.project_contracts (id uuid primary key default gen_random_uuid(), project_id uuid not null unique references public.projects(id) on delete cascade,
  start_date date not null default current_date, end_date date not null default (current_date + interval '1 mon')::date,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), constraint project_contracts_period_chk check (end_date >= start_date));
create table if not exists public.project_cycles (id uuid primary key default gen_random_uuid(), project_id uuid not null references public.projects(id) on delete cascade,
  cycle_no integer not null default 1, period_start date, period_end date, snapshot jsonb not null default '{}'::jsonb, archived_at timestamptz not null default now());
alter table public.project_contracts enable row level security; alter table public.project_cycles enable row level security;
grant select, insert, update, delete on public.project_contracts, public.project_cycles to authenticated;
create policy pcontracts_write on public.project_contracts for all using (exists (select 1 from public.projects p where p.id = project_id and p.agency_id = my_agency() and can_edit('projects')));
create policy pcycles_write on public.project_cycles for all using (exists (select 1 from public.projects p where p.id = project_id and p.agency_id = my_agency() and can_edit('projects')));

-- Триггер гайдов нового агентства и строки «Инструментов» как в боевой базе до миграции 20261230060000_tools_start_empty: два стандартных гайда и три чужих (без агентства: лишнее агентство в заглушке сбило бы другие проверки).
create or replace function public.tg_seed_academy_guides() returns trigger language plpgsql security definer set search_path to 'public' as $$
begin perform public.seed_academy_guides(new.id); return new; end $$;
create trigger trg_seed_academy_guides after insert on public.agencies for each row execute function public.tg_seed_academy_guides();
insert into public.tools (agency_id, category, name, kind, url) values
  (null, 'Академия · Старт', 'Старт — первые 30 дней', 'Гайд', 'https://detroyd.com/guides/start.html'),
  (null, 'Академия · Поток работы', 'Циклы — экспертный', 'Гайд', 'https://detroyd.com/guides/cycles-pro.html'),
  (null, 'Академия · Старт', 'Наш гайд', 'Гайд', 'https://example.com/guide.html'),
  (null, 'Ссылки', 'Старт', 'Ссылка', 'https://detroyd.com/guides/start.html'),
  (null, 'Аналитика', 'Таблица', 'Sheets', 'https://example.com/t');

-- «База знаний»: материалы и уроки (сверено с боевой базой 2026-12-30)
create table if not exists public.kb_materials (id uuid primary key default gen_random_uuid(), agency_id uuid not null references public.agencies(id) on delete cascade,
  project_id uuid references public.projects(id) on delete cascade, category text not null, title text not null, kind text, url text, created_at timestamptz default now());
create table if not exists public.kb_lessons (id uuid primary key default gen_random_uuid(), agency_id uuid not null references public.agencies(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null, rule_key text not null default '', kind text not null default 'note' check (kind in ('risk', 'find', 'note')),
  title text not null, body text not null, math jsonb not null default '[]'::jsonb, facts jsonb not null default '{}'::jsonb,
  status text not null default 'checking' check (status in ('confirmed', 'checking', 'refuted')), status_note text not null default '', checked_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
alter table public.kb_materials enable row level security; alter table public.kb_lessons enable row level security;
grant select, insert, update, delete on public.kb_materials, public.kb_lessons to authenticated;
create policy kb_read on public.kb_materials for select using (agency_id = my_agency() and can_view('kb'));
create policy kb_scope_restrict on public.kb_materials as restrictive for select using (project_id is null or (select public.rls_scope_all()) or project_id = any ((select public.rls_member_projects())::uuid[]));
create policy kb_write on public.kb_materials for all using (agency_id = my_agency() and can_edit('kb')) with check (agency_id = my_agency() and can_edit('kb'));
create policy kb_super_all on public.kb_materials for all using (is_super()) with check (is_super());
create policy kb_lessons_read on public.kb_lessons for select using (agency_id = my_agency() and can_view('kb'));
create policy kb_lessons_write on public.kb_lessons for all using (agency_id = my_agency() and can_edit('kb')) with check (agency_id = my_agency() and can_edit('kb'));
create policy kb_lessons_super on public.kb_lessons for all using (is_super()) with check (is_super());
create table if not exists public.project_services (id uuid primary key default gen_random_uuid(), project_id uuid not null references public.projects(id) on delete cascade,
  service text, tariff text, mrr numeric default 0, cost numeric default 0, status text default 'active', start_date date, end_date date, sort int default 0, created_at timestamptz default now());
alter table public.projects add column if not exists cost bigint default 0;
alter table public.project_stages add column if not exists completed_at timestamptz;

-- ═══ Для 20261230170000_db_advice: представления, правила и функции — как в боевой базе 2026-12-30 ═══
-- auth.role() в бою берётся из токена; здесь, если его не задали, — роль, под которой идёт запрос
create or replace function auth.role() returns text language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), current_user::text) $$;
alter table public.google_accounts add column if not exists connected_by uuid, add column if not exists google_email text, add column if not exists google_sub text,
  add column if not exists scopes text[], add column if not exists is_primary boolean default true, add column if not exists last_error text,
  add column if not exists last_sync_at timestamptz, add column if not exists settings jsonb, add column if not exists created_at timestamptz default now(),
  add column if not exists updated_at timestamptz default now();
alter table public.google_accounts enable row level security;      -- правил нет, как и у miro_accounts: токены видит только сервер
create table if not exists public.miro_accounts (id uuid primary key default gen_random_uuid(), agency_id uuid, connected_by uuid, miro_user_id text, miro_team_id text,
  team_name text, scopes text[], access_token text, refresh_token text, expires_at timestamptz, status text, last_error text,
  created_at timestamptz default now(), updated_at timestamptz default now(), team_type text);
alter table public.miro_accounts enable row level security;
create or replace view public.google_status as
 SELECT a.id, a.agency_id, a.google_email, a.scopes, a.status, a.is_primary, a.last_error, a.last_sync_at, a.created_at, p.full_name AS connected_by_name
   FROM google_accounts a LEFT JOIN profiles p ON p.id = a.connected_by WHERE a.agency_id = my_agency_id() OR is_super();
create or replace view public.miro_status as
 SELECT a.id, a.agency_id, a.miro_team_id, a.team_name, a.scopes, a.status, a.last_error, a.created_at, a.updated_at, p.full_name AS connected_by_name, a.team_type
   FROM miro_accounts a LEFT JOIN profiles p ON p.id = a.connected_by WHERE a.agency_id = my_agency_id() OR is_super();
revoke all on public.google_status, public.miro_status from anon, authenticated;
grant select on public.google_status, public.miro_status to authenticated;
drop policy if exists ps_read on public.platform_settings;
create policy platform_settings_read on public.platform_settings for select using (auth.role() = 'authenticated');
create table if not exists public.platform_snapshots (id uuid primary key default gen_random_uuid(), day date, data jsonb, created_at timestamptz default now());
alter table public.platform_snapshots enable row level security;
create policy platform_snapshots_read on public.platform_snapshots for select using (auth.role() = 'authenticated');
create policy platform_snapshots_super_write on public.platform_snapshots for all using ((select is_super())) with check ((select is_super()));
create policy tariffs_read on public.tariffs for select using (auth.role() = 'authenticated');
create or replace function public.pev_len(v jsonb) returns integer language sql immutable as $$
  select case when jsonb_typeof(v) = 'array' then jsonb_array_length(v) else 0 end
$$;
-- в бою девятнадцать гайдов; здесь хватает одной строки
create or replace function public.academy_guides() returns table (category text, name text, url text, ord integer) language sql immutable as $$
  select * from (values ('Академия · Старт', 'Старт — первые 30 дней', 'https://detroyd.com/guides/start.html', 1)) as t(category, name, url, ord) $$;
-- прежний вход по логину: в бою функция есть, в миграциях её нет (20261230170000 её закрывает)
create or replace function public.login_email(p_login text) returns text language sql security definer set search_path = public, pg_temp as $$ select null::text $$;
grant execute on function public.login_email(text) to anon, authenticated;
