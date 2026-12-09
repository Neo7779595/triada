-- «Стратегия»: клиенту можно показать и доску Miro, и PDF — на выбор.
--
-- Новый режим strategy = 'both'. В нём клиенту отдаются и доска (если она
-- открыта), и отмеченные PDF; переключается он между ними сам. Остальные
-- режимы и все прежние правила не меняются.
--
-- Меняются два правила чтения у клиента — к ним добавлено 'both'.
-- Прежний текст обоих — в 20261209120000_project_presentations.sql.

begin;
set local lock_timeout = '3s';
set local statement_timeout = '60s';

-- Новое ограничение шире старого: все строки ему заведомо удовлетворяют,
-- поэтому без полного прохода по таблице под исключительной блокировкой.
alter table public.projects drop constraint if exists projects_client_views_chk;
alter table public.projects add constraint projects_client_views_chk check (
  jsonb_typeof(client_views) = 'object'
  and coalesce(client_views->>'strategy', 'miro') in ('miro', 'pdf', 'both', 'none')
  and coalesce(client_views->>'smm', 'report') in ('report', 'pdf')
) not valid;
alter table public.projects validate constraint projects_client_views_chk;

drop policy if exists prs_client_read on public.project_presentations;
create policy prs_client_read on public.project_presentations
  for select using (
    client_visible
    and is_client_of(project_id)
    and cl_view(project_id, section) in ('pdf', 'both')
    and not cl_module_hidden(project_id, case section when 'strategy' then 'board' else 'reports' end)
  );

drop policy if exists miro_boards_client_read on public.miro_boards;
create policy miro_boards_client_read on public.miro_boards
  for select using (
    client_visible and is_client_of(project_id)
    and not cl_module_hidden(project_id, 'board')
    and cl_view(project_id, 'strategy') in ('miro', 'both')
  );

commit;

-- ─── Откат (вручную, если понадобится) ───────────────────────────────────
-- update public.projects set client_views = client_views || '{"strategy":"pdf"}'
--  where client_views->>'strategy' = 'both';
-- затем старые ограничение и политики из 20261209120000_project_presentations.sql:
--   strategy in ('miro','pdf','none'); prs_client_read: cl_view(...) = 'pdf';
--   miro_boards_client_read: cl_view(project_id, 'strategy') = 'miro'.
