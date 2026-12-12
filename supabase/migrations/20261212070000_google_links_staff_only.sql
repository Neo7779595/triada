-- google_links — служебные связи с Google: календари и события проектов, папки и таблицы Диска.
--
-- Было: читать связи своего агентства мог любой вошедший — включая клиентов агентства и уволенных.
-- Клиент так видел номера всех проектов агентства, их задачи со сроком и движение по ним, номера
-- календарей и файлов на Диске — по всем клиентам агентства, не только по своему проекту.
--
-- Кабинет и клиентский кабинет эту таблицу не читают вовсе: с ней работают только функции на сервере
-- (google-cal, google-drive, google-auth — ключом service_role) и служебные функции базы с правами
-- владельца (drive_sheets_todo, drive_sheet_mark). Экран «Интеграции» читает только счётчики —
-- представление integration_objects; оно отдавало их тоже любому вошедшему агентства.
-- Стало: связи и счётчики видят только действующие сотрудники своего агентства (владелец, сотрудник;
-- суперадмин — всё). Клиент, уволенный и аноним — ничего. Писать из браузера по-прежнему никто не может
-- (правил на запись нет), теперь и права на запись у браузерных ролей сняты.
-- Повторный запуск безопасен. Откат: supabase/rollback/20261212070000_google_links_staff_only.down.sql.

begin;
set local lock_timeout = '3s';   -- google-cal пишет в таблицу постоянно: не висеть за чужими транзакциями

/* Действующий сотрудник агентства: профиль есть, не уволен, роль — владелец или сотрудник
   (суперадмина правило пропускает отдельно, через is_super). Без аргумента — чтобы правило считало его
   один раз на запрос, а не на каждую строку (как в 20261210200000_rls_fast). */
drop function if exists public.gl_staff_of(uuid);
create or replace function public.gl_is_staff()
returns boolean language sql stable security definer set search_path to public, pg_temp as $$
  select exists (select 1 from public.profiles p
                  where p.id = auth.uid() and p.archived_at is null and p.role::text in ('agency_owner', 'member'))
$$;
revoke all on function public.gl_is_staff() from public, anon;
grant execute on function public.gl_is_staff() to authenticated;

alter table public.google_links enable row level security;
drop policy if exists google_links_read on public.google_links;
drop policy if exists google_links_staff_read on public.google_links;
create policy google_links_staff_read on public.google_links for select to authenticated
  using ((select public.is_super()) or (agency_id = (select public.my_agency_id()) and (select public.gl_is_staff())));

/* правила SELECT складываются через «или»: любое другое правило на таблице снова открыло бы её клиентам */
do $$
begin
  if exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'google_links' and policyname <> 'google_links_staff_read') then
    raise exception 'google_links: есть другие правила доступа (%), разберитесь до применения',
      (select string_agg(policyname, ', ') from pg_policies where schemaname = 'public' and tablename = 'google_links' and policyname <> 'google_links_staff_read');
  end if;
end $$;

revoke all on public.google_links from anon, authenticated;
grant select on public.google_links to authenticated;

/* счётчики для экрана «Интеграции»: то же представление, только для сотрудников своего агентства
   (столбцы и их порядок прежние — кабинет читает select *) */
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
  WHERE (select public.is_super()) OR (a.id = (select public.my_agency_id()) AND (select public.gl_is_staff()));
revoke all on public.integration_objects from anon;
grant select on public.integration_objects to authenticated;

commit;
