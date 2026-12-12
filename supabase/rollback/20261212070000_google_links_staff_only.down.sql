-- Откат 20261212070000_google_links_staff_only.sql — только вручную: возвращает прежнее правило
-- (связи и счётчики агентства читает любой его вошедший, включая клиентов). Права на запись и чтение
-- анонимом не возвращаем: правил на запись не было и нет, анониму таблица не нужна.
begin;
set local lock_timeout = '3s';
drop policy if exists google_links_staff_read on public.google_links;
drop policy if exists google_links_read on public.google_links;
create policy google_links_read on public.google_links for select to authenticated
  using ((agency_id = (select public.my_agency_id())) or (select public.is_super()));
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
drop function if exists public.gl_is_staff();
drop function if exists public.gl_staff_of(uuid);
commit;
