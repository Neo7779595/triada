-- Откат 20261230170000_db_advice: представления, правила и функции — ровно как в боевой базе 2026-12-30.
-- Внимание: google_status и miro_status снова станут видны и клиентам агентства.
begin;

create or replace view public.client_projects as
 SELECT id, name, logo, logo_url, service, category, status, mrr, created_at, cl_hidden, client_id, tg_chat_id, client_views
   FROM public.projects p
  WHERE client_id = auth.uid();
alter view public.client_projects reset (security_invoker);
alter view public.client_projects set (security_barrier = true);

create or replace view public.google_status as
 SELECT a.id, a.agency_id, a.google_email, a.scopes, a.status, a.is_primary, a.last_error, a.last_sync_at, a.created_at, p.full_name AS connected_by_name
   FROM public.google_accounts a
     LEFT JOIN public.profiles p ON p.id = a.connected_by
  WHERE a.agency_id = public.my_agency_id() OR public.is_super();
alter view public.google_status reset (security_invoker, security_barrier);

create or replace view public.miro_status as
 SELECT a.id, a.agency_id, a.miro_team_id, a.team_name, a.scopes, a.status, a.last_error, a.created_at, a.updated_at, p.full_name AS connected_by_name, a.team_type
   FROM public.miro_accounts a
     LEFT JOIN public.profiles p ON p.id = a.connected_by
  WHERE a.agency_id = public.my_agency_id() OR public.is_super();
alter view public.miro_status reset (security_invoker, security_barrier);

create or replace view public.integration_objects as
 SELECT a.id AS agency_id,
    COALESCE(g.calendars, 0::bigint)::integer AS calendars,
    COALESCE(g.events, 0::bigint)::integer AS events,
    COALESCE(g.folders, 0::bigint)::integer AS folders,
    COALESCE(g.sheets, 0::bigint)::integer AS sheets,
    COALESCE(m.boards, 0::bigint)::integer AS boards,
    m.last_board_at
   FROM public.agencies a
     LEFT JOIN ( SELECT google_links.agency_id,
            count(*) FILTER (WHERE google_links.kind = 'calendar'::text) AS calendars,
            count(*) FILTER (WHERE google_links.kind = 'event'::text) AS events,
            count(*) FILTER (WHERE google_links.kind = 'folder'::text) AS folders,
            count(*) FILTER (WHERE google_links.kind = 'sheet'::text) AS sheets
           FROM public.google_links
          GROUP BY google_links.agency_id) g ON g.agency_id = a.id
     LEFT JOIN ( SELECT miro_boards.agency_id,
            count(*) AS boards,
            max(miro_boards.created_at) AS last_board_at
           FROM public.miro_boards
          GROUP BY miro_boards.agency_id) m ON m.agency_id = a.id
  WHERE (select public.is_super()) OR (a.id = (select public.my_agency_id()) AND (select public.gl_is_staff()));
alter view public.integration_objects reset (security_invoker, security_barrier);
grant all on public.integration_objects to authenticated;

do $$ begin   -- повторный откат: схемы уже нет. Чужое в ней не трогаем
  if to_regnamespace('private') is null then return; end if;
  drop function if exists private.client_projects_rows(), private.google_status_rows(), private.miro_status_rows(), private.integration_objects_rows();
  if not exists (select 1 from pg_class where relnamespace = to_regnamespace('private')) and not exists (select 1 from pg_proc where pronamespace = to_regnamespace('private'))
  then drop schema private; end if;
end $$;

alter policy platform_settings_read on public.platform_settings using (auth.role() = 'authenticated');
alter policy platform_snapshots_read on public.platform_snapshots using (auth.role() = 'authenticated');
alter policy tariffs_read on public.tariffs using (auth.role() = 'authenticated');

alter function public.pev_len(jsonb) reset search_path;
alter function public.academy_guides() reset search_path;
alter function public.gcal_mail_cap() reset search_path;
alter function public.fin_dist_v2(jsonb) reset search_path;
alter function public.fin_dist_has_owner(jsonb) reset search_path;
alter function public.fin_dist_owner_keys(jsonb) reset search_path;
alter function public.fin_dist_owner_strip(jsonb) reset search_path;
alter function public.fin_plan_kind_ok(text, uuid, text) reset search_path;
alter function public._planner_uuid(text) reset search_path;
alter function public._planner_stop_at(timestamptz, integer, timestamptz) reset search_path;
alter function public._tools_cat(text) reset search_path;

do $$ begin
  if to_regprocedure('public.login_email(text)') is not null then grant execute on function public.login_email(text) to anon, authenticated; end if;
end $$;

commit;
