-- Скрытый раздел «Отчёты» закрывает готовые отчёты и в базе.
--
-- Раньше агентство, скрыв клиенту «Отчёты», прятало их только с экрана: база
-- по-прежнему отдавала клиенту строки reports (правила client_select_own_reports
-- и reports_read пускают его по is_client_of). У «Документов» (pdocs_client_read),
-- рекламы (ad_accounts_read) и PDF-отчётов (prs_client_read) скрытие уже
-- проверяется в базе — теперь так же и у готовых отчётов.
--
-- Ограничивающее правило касается только клиента своего проекта: сотрудников
-- агентства и суперпользователя оно не трогает (is_client_of для них ложно).
-- Остальные правила reports не меняются.

begin;
set local lock_timeout = '3s';
set local statement_timeout = '60s';

drop policy if exists reports_client_hidden on public.reports;
create policy reports_client_hidden on public.reports
  as restrictive for select using (
    not (coalesce(is_client_of(project_id), false) and coalesce(cl_module_hidden(project_id, 'reports'), false))
  );

commit;

-- ─── Откат (вручную, если понадобится) ───────────────────────────────────
-- drop policy if exists reports_client_hidden on public.reports;
