-- Предупреждения советника Supabase: четыре представления, три медленных правила, одиннадцать функций без search_path.
--
-- 1. Представления client_projects, google_status, miro_status и integration_objects читали таблицы правами владельца
--    базы («Security Definer View»). Теперь они — с правами того, кто читает, а сами строки отдают узкие функции
--    из схемы private: те же столбцы, то же условие. Схема private через API не видна, вызвать функцию напрямую
--    из браузера нельзя. Таблицы с токенами (google_accounts, miro_accounts) кабинету по-прежнему закрыты.
--    Заодно почту Google и команду Miro агентства больше не видит клиент: только сотрудники, как и счётчики
--    integration_objects с миграции 20261212070000. Кабинет клиента эти представления не читает.
-- 2. Правила чтения platform_settings, platform_snapshots и tariffs считали auth.role() на каждой строке —
--    теперь один раз на запрос. Кому что видно — прежнее.
-- 3. Функциям закреплён search_path. Тела те же, ни в индексах, ни в ограничениях, ни в правилах они не стоят.
-- 4. login_email(логин) отдавала почту человека любому, даже без входа. Это прежний вход: с 20261230040000 кабинет
--    спрашивает login_resolve, и та называет почту только вместе с верным паролем. Старую закрываем, не удаляя.

begin;

-- ─── 1. Представления ────────────────────────────────────────────────────
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

create or replace function private.client_projects_rows()
returns table (id uuid, name text, logo text, logo_url text, service text, category text, status text, mrr bigint, created_at timestamptz,
  cl_hidden jsonb, client_id uuid, tg_chat_id text, client_views jsonb)
language sql stable security definer rows 10 set search_path = pg_catalog, public, pg_temp as $$
  select p.id, p.name, p.logo, p.logo_url, p.service, p.category, p.status, p.mrr, p.created_at, p.cl_hidden, p.client_id, p.tg_chat_id, p.client_views
    from public.projects p
   where p.client_id = (select auth.uid()) $$;

create or replace function private.google_status_rows()
returns table (id uuid, agency_id uuid, google_email text, scopes text[], status text, is_primary boolean, last_error text,
  last_sync_at timestamptz, created_at timestamptz, connected_by_name text)
language sql stable security definer rows 5 set search_path = pg_catalog, public, pg_temp as $$
  select a.id, a.agency_id, a.google_email, a.scopes, a.status, a.is_primary, a.last_error, a.last_sync_at, a.created_at, p.full_name
    from public.google_accounts a
    left join public.profiles p on p.id = a.connected_by
   where (select public.is_super()) or (a.agency_id = (select public.my_agency_id()) and (select public.gl_is_staff())) $$;

create or replace function private.miro_status_rows()
returns table (id uuid, agency_id uuid, miro_team_id text, team_name text, scopes text[], status text, last_error text,
  created_at timestamptz, updated_at timestamptz, connected_by_name text, team_type text)
language sql stable security definer rows 5 set search_path = pg_catalog, public, pg_temp as $$
  select a.id, a.agency_id, a.miro_team_id, a.team_name, a.scopes, a.status, a.last_error, a.created_at, a.updated_at, p.full_name, a.team_type
    from public.miro_accounts a
    left join public.profiles p on p.id = a.connected_by
   where (select public.is_super()) or (a.agency_id = (select public.my_agency_id()) and (select public.gl_is_staff())) $$;

create or replace function private.integration_objects_rows()
returns table (agency_id uuid, calendars integer, events integer, folders integer, sheets integer, boards integer, last_board_at timestamptz)
language sql stable security definer rows 5 set search_path = pg_catalog, public, pg_temp as $$
  select a.id, coalesce(g.calendars, 0)::integer, coalesce(g.events, 0)::integer, coalesce(g.folders, 0)::integer, coalesce(g.sheets, 0)::integer,
         coalesce(m.boards, 0)::integer, m.last_board_at
    from public.agencies a
    left join lateral (select count(*) filter (where l.kind = 'calendar') as calendars, count(*) filter (where l.kind = 'event') as events,
                              count(*) filter (where l.kind = 'folder') as folders, count(*) filter (where l.kind = 'sheet') as sheets
                         from public.google_links l where l.agency_id = a.id) g on true
    left join lateral (select count(*) as boards, max(b.created_at) as last_board_at from public.miro_boards b where b.agency_id = a.id) m on true
   where (select public.is_super()) or (a.id = (select public.my_agency_id()) and (select public.gl_is_staff())) $$;

revoke all on function private.client_projects_rows(), private.google_status_rows(), private.miro_status_rows(), private.integration_objects_rows()
  from public, anon;
grant execute on function private.client_projects_rows(), private.google_status_rows(), private.miro_status_rows(), private.integration_objects_rows()
  to authenticated, service_role;

create or replace view public.client_projects with (security_barrier = true, security_invoker = true) as
  select id, name, logo, logo_url, service, category, status, mrr, created_at, cl_hidden, client_id, tg_chat_id, client_views
    from private.client_projects_rows();
create or replace view public.google_status with (security_barrier = true, security_invoker = true) as
  select id, agency_id, google_email, scopes, status, is_primary, last_error, last_sync_at, created_at, connected_by_name
    from private.google_status_rows();
create or replace view public.miro_status with (security_barrier = true, security_invoker = true) as
  select id, agency_id, miro_team_id, team_name, scopes, status, last_error, created_at, updated_at, connected_by_name, team_type
    from private.miro_status_rows();
create or replace view public.integration_objects with (security_barrier = true, security_invoker = true) as
  select agency_id, calendars, events, folders, sheets, boards, last_board_at
    from private.integration_objects_rows();

-- кабинету — только читать; анониму — ничего
revoke all on public.client_projects, public.google_status, public.miro_status, public.integration_objects from public, anon, authenticated;
grant select on public.client_projects, public.google_status, public.miro_status, public.integration_objects to authenticated;

-- ─── 2. Правила: роль — один раз на запрос ───────────────────────────────
alter policy platform_settings_read on public.platform_settings using ((select auth.role()) = 'authenticated');
alter policy platform_snapshots_read on public.platform_snapshots using ((select auth.role()) = 'authenticated');
alter policy tariffs_read on public.tariffs using ((select auth.role()) = 'authenticated');

-- ─── 3. Функции: закреплённый search_path ────────────────────────────────
alter function public.pev_len(jsonb) set search_path = pg_catalog, public, pg_temp;
alter function public.academy_guides() set search_path = pg_catalog, public, pg_temp;
alter function public.gcal_mail_cap() set search_path = pg_catalog, public, pg_temp;
alter function public.fin_dist_v2(jsonb) set search_path = pg_catalog, public, pg_temp;
alter function public.fin_dist_has_owner(jsonb) set search_path = pg_catalog, public, pg_temp;
alter function public.fin_dist_owner_keys(jsonb) set search_path = pg_catalog, public, pg_temp;
alter function public.fin_dist_owner_strip(jsonb) set search_path = pg_catalog, public, pg_temp;
alter function public.fin_plan_kind_ok(text, uuid, text) set search_path = pg_catalog, public, pg_temp;
alter function public._planner_uuid(text) set search_path = pg_catalog, public, pg_temp;
alter function public._planner_stop_at(timestamptz, integer, timestamptz) set search_path = pg_catalog, public, pg_temp;
alter function public._tools_cat(text) set search_path = pg_catalog, public, pg_temp;

-- ─── 4. Прежний вход по логину ──────────────────────────────────────────
do $$ begin
  if to_regprocedure('public.login_email(text)') is not null then revoke all on function public.login_email(text) from public, anon, authenticated; end if;
end $$;

commit;

-- ─── Откат: supabase/rollback/20261230170000_db_advice.down.sql ───
