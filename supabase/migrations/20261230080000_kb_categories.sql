-- Категории «Базы знаний» общие для агентства. Раньше они лежали в браузере того, кто их завёл: коллеги их не видели,
-- а после чистки браузера категория пропадала. Свои прежние категории кабинет переносит сюда сам, один раз.
-- Права как у kb_materials: читает тот, кому открыт раздел, меняет тот, кому можно править. Повторный запуск не падает.
-- Откат: supabase/rollback/20261230080000_kb_categories.down.sql
begin;
set local lock_timeout = '3s';
create table if not exists public.kb_categories (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  color text check (color is null or color ~* '^#[0-9a-f]{3,8}$'),
  sort int not null default 0,
  created_at timestamptz not null default now()
);
create unique index if not exists kb_categories_name on public.kb_categories (agency_id, lower(btrim(name)));

alter table public.kb_categories enable row level security;
revoke all on public.kb_categories from public, anon, authenticated;
grant select, insert, update, delete on public.kb_categories to authenticated;
grant all on public.kb_categories to service_role;

drop policy if exists kb_categories_read on public.kb_categories;
create policy kb_categories_read on public.kb_categories for select to authenticated
  using (agency_id = (select public.my_agency()) and (select public.can_view('kb')));
drop policy if exists kb_categories_write on public.kb_categories;
create policy kb_categories_write on public.kb_categories for all to authenticated
  using (agency_id = (select public.my_agency()) and (select public.can_edit('kb')))
  with check (agency_id = (select public.my_agency()) and (select public.can_edit('kb')));

drop trigger if exists agency_frozen_guard on public.kb_categories;
create trigger agency_frozen_guard before insert or update or delete on public.kb_categories
  for each statement execute function public.agency_frozen_guard();
commit;
