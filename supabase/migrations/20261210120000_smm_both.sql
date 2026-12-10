-- SMM: клиенту можно показать и отчёты платформы, и PDF — на выбор.
--
-- Новый режим smm = 'both'. Правила чтения его уже понимают и не меняются:
--   reports_client_smm_mode закрывает готовые SMM-отчёты только при 'pdf';
--   prs_client_read отдаёт отмеченные PDF при 'pdf' и 'both'.
-- Меняется ограничение на значения режима — к SMM добавлено 'both', — и
-- явно закрепляется, что представление client_projects клиенту только читать.
-- Прежний текст — в 20261209150000_strategy_both.sql.

begin;
set local lock_timeout = '3s';
set local statement_timeout = '60s';

-- Новое ограничение шире старого: все строки ему заведомо удовлетворяют.
-- Проверка существующих строк идёт в той же транзакции под блокировкой
-- таблицы (lock_timeout выше) — проектов единицы сотен, это миг.
alter table public.projects drop constraint if exists projects_client_views_chk;
alter table public.projects add constraint projects_client_views_chk check (
  jsonb_typeof(client_views) = 'object'
  and coalesce(client_views->>'strategy', 'miro') in ('miro', 'pdf', 'both', 'none')
  and coalesce(client_views->>'smm', 'report') in ('report', 'pdf', 'both')
) not valid;
alter table public.projects validate constraint projects_client_views_chk;

-- Представление клиента — только для чтения. В боевой базе так и есть
-- (у authenticated только SELECT); закрепляем явно, чтобы пересоздание
-- представления или права по умолчанию не дали клиенту через него менять
-- свой проект — режим показа, скрытые разделы, client_id.
revoke all on public.client_projects from anon, authenticated;
grant select on public.client_projects to authenticated;

commit;

-- ─── Откат (вручную, если понадобится) ───────────────────────────────────
-- update public.projects set client_views = client_views || '{"smm":"report"}'
--  where client_views->>'smm' = 'both';
-- затем ограничение из 20261209150000_strategy_both.sql: smm in ('report','pdf').
