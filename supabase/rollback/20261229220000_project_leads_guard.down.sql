-- Откат 20261229220000_project_leads_guard: менеджеров снова меняет любой, кому разрешено править проекты.
begin;
drop trigger if exists trg_guard_project_leads on public.projects;
drop function if exists public.guard_project_leads();
drop function if exists public.project_leads_set(jsonb, uuid);
commit;
