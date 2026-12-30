-- Откат 20261230070000_project_hotkeys: букву снова выбирает браузер (сайт умеет это сам, если поля нет).
begin;
drop trigger if exists trg_project_hotkey on public.projects;
drop function if exists public.trg_project_hotkey();
drop function if exists public._project_hotkey_pick(uuid, text, uuid);
drop index if exists public.projects_hk_key_uq;
alter table public.projects drop constraint if exists projects_hk_key_chk, drop column if exists hk_key;
commit;
