-- PDF-презентации в «Стратегии» и «SMM отчёте» + выбор, что видит клиент.
--
-- Что меняется:
--   1. projects.client_views — что показываем клиенту в двух разделах:
--        strategy: 'miro' (как было) | 'pdf' | 'none'
--        smm:      'report' (как было) | 'pdf'
--      Пустой объект = старое поведение, поэтому текущие проекты не меняются.
--   2. project_presentations — загруженные PDF: раздел, месяц, название.
--      В одном месяце файлов сколько угодно.
--   3. Корзина project-presentations — закрытая, только PDF, до 50 МБ.
--      Ссылку на файл подписывает сам пользователь, но только на файл, строку
--      которого ему отдают правила таблицы: право решает одно место.
--   4. Клиент:
--      - видит только открытые ему PDF и только когда в разделе выбран PDF;
--      - не видит доску Miro, если в «Стратегии» выбрано не Miro;
--      - не видит готовые SMM-отчёты, если в SMM выбран PDF.
--
-- Всё только добавляется; единственная заменённая политика — чтение доски Miro
-- клиентом: к ней добавлено условие режима, по умолчанию оно истинно.

begin;

-- ─── 1. Режим показа ─────────────────────────────────────────────────────
alter table public.projects
  add column if not exists client_views jsonb not null default '{}'::jsonb;

alter table public.projects drop constraint if exists projects_client_views_chk;
alter table public.projects add constraint projects_client_views_chk check (
  jsonb_typeof(client_views) = 'object'
  and coalesce(client_views->>'strategy', 'miro') in ('miro', 'pdf', 'none')
  and coalesce(client_views->>'smm', 'report') in ('report', 'pdf')
);

-- Режим раздела без доступа к строке проекта: клиенту projects закрыт.
create or replace function public.cl_view(pid uuid, key text)
returns text language sql stable security definer set search_path to 'public' as $$
  select case key
    when 'strategy' then coalesce((select p.client_views->>'strategy' from projects p where p.id = pid), 'miro')
    when 'smm'      then coalesce((select p.client_views->>'smm'      from projects p where p.id = pid), 'report')
  end
$$;
revoke all on function public.cl_view(uuid, text) from public;
grant execute on function public.cl_view(uuid, text) to authenticated;

-- Клиент читает проект через представление: добавляем колонку в конец.
create or replace view public.client_projects as
  select id, name, logo, logo_url, service, category, status, mrr, created_at,
         cl_hidden, client_id, tg_chat_id, client_views
    from projects p
   where client_id = auth.uid();

-- ─── 2. Таблица презентаций ──────────────────────────────────────────────
create table if not exists public.project_presentations (
  id             uuid primary key default gen_random_uuid(),
  agency_id      uuid not null references public.agencies(id) on delete cascade,
  project_id     uuid not null references public.projects(id) on delete cascade,
  section        text not null check (section in ('strategy', 'smm')),
  title          text not null check (char_length(btrim(title)) between 1 and 160),
  period         date not null check (extract(day from period) = 1),   -- месяц: первое число
  storage_path   text not null unique,
  size_bytes     bigint not null default 0 check (size_bytes >= 0),
  client_visible boolean not null default false,
  created_by     uuid references public.profiles(id) on delete set null,
  created_at     timestamptz not null default now()
);
create index if not exists project_presentations_list
  on public.project_presentations (project_id, section, period desc, created_at desc);

alter table public.project_presentations enable row level security;

drop policy if exists prs_super on public.project_presentations;
create policy prs_super on public.project_presentations
  for all using (is_super()) with check (is_super());

-- Сотрудник: своё агентство, проект в его области видимости.
drop policy if exists prs_read on public.project_presentations;
create policy prs_read on public.project_presentations
  for select using (
    agency_id = my_agency()
    and exists (select 1 from projects p where p.id = project_id and p.agency_id = my_agency())
    and can_view('projects') and can_see_project(project_id)
  );

drop policy if exists prs_insert on public.project_presentations;
create policy prs_insert on public.project_presentations
  for insert with check (
    agency_id = my_agency()
    and exists (select 1 from projects p where p.id = project_id and p.agency_id = my_agency())
    and can_edit('projects') and can_see_project(project_id)
    and storage_path like (my_agency()::text || '/' || project_id::text || '/%')
  );

drop policy if exists prs_update on public.project_presentations;
create policy prs_update on public.project_presentations
  for update using (
    agency_id = my_agency() and can_edit('projects') and can_see_project(project_id)
  ) with check (
    agency_id = my_agency() and can_edit('projects') and can_see_project(project_id)
  );

drop policy if exists prs_delete on public.project_presentations;
create policy prs_delete on public.project_presentations
  for delete using (
    agency_id = my_agency() and can_edit('projects') and can_see_project(project_id)
  );

-- Клиент: свой проект, файл открыт, в разделе выбран PDF, раздел не скрыт.
drop policy if exists prs_client_read on public.project_presentations;
create policy prs_client_read on public.project_presentations
  for select using (
    client_visible
    and is_client_of(project_id)
    and cl_view(project_id, section) = 'pdf'
    and not cl_module_hidden(project_id, case section when 'strategy' then 'board' else 'reports' end)
  );

-- Путь и автор фиксируются при загрузке: правкой нельзя «перевесить» строку
-- на чужой файл или чужой проект.
create or replace function public.prs_freeze()
returns trigger language plpgsql set search_path to 'public' as $$
begin
  if new.storage_path <> old.storage_path or new.project_id <> old.project_id
     or new.agency_id <> old.agency_id or new.section <> old.section
     or new.created_by is distinct from old.created_by or new.created_at <> old.created_at then
    raise exception 'presentation: only title, period and client_visible can change';
  end if;
  return new;
end $$;
drop trigger if exists prs_freeze on public.project_presentations;
create trigger prs_freeze before update on public.project_presentations
  for each row execute function public.prs_freeze();

-- ─── 3. Корзина ──────────────────────────────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('project-presentations', 'project-presentations', false, 52428800, array['application/pdf'])
on conflict (id) do update
  set public = false, file_size_limit = 52428800, allowed_mime_types = array['application/pdf'];

-- Загрузка и удаление: в папку своего агентства, с правом править проекты.
drop policy if exists prs_obj_insert on storage.objects;
create policy prs_obj_insert on storage.objects
  for insert to authenticated with check (
    bucket_id = 'project-presentations'
    and (storage.foldername(name))[1] = my_agency()::text
    and can_edit('projects')
  );

drop policy if exists prs_obj_delete on storage.objects;
create policy prs_obj_delete on storage.objects
  for delete to authenticated using (
    bucket_id = 'project-presentations'
    and (storage.foldername(name))[1] = my_agency()::text
    and can_edit('projects')
  );

-- Чтение (подпись ссылки): только если правила таблицы отдают строку этого
-- файла. Подзапрос идёт с правами того, кто спрашивает, — и для сотрудника,
-- и для клиента решают те же политики, что выше.
drop policy if exists prs_obj_select on storage.objects;
create policy prs_obj_select on storage.objects
  for select to authenticated using (
    bucket_id = 'project-presentations'
    and exists (select 1 from public.project_presentations pp where pp.storage_path = objects.name)
  );

-- ─── 4. Что клиент перестаёт видеть ──────────────────────────────────────
-- Доска Miro: только в режиме «Miro». Для существующих проектов режим пуст =
-- 'miro', поведение прежнее.
drop policy if exists miro_boards_client_read on public.miro_boards;
create policy miro_boards_client_read on public.miro_boards
  for select using (
    client_visible and is_client_of(project_id)
    and not cl_module_hidden(project_id, 'board')
    and cl_view(project_id, 'strategy') = 'miro'
  );

-- Готовые SMM-отчёты: ограничивающая политика, сотрудников не касается.
drop policy if exists reports_client_smm_mode on public.reports;
create policy reports_client_smm_mode on public.reports
  as restrictive for select using (
    not (kind = 'SMM' and is_client_of(project_id) and cl_view(project_id, 'smm') = 'pdf')
  );

commit;
