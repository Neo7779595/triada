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
-- клиентом: к ней добавлено условие режима, по умолчанию оно истинно (её
-- прежний текст сверен с боевой базой 2026-12-09, откат — в конце файла).
--
-- Таблицы projects и storage.objects берутся на короткую исключительную
-- блокировку. Если их держит долгий запрос, миграция не ждёт и не копит за
-- собой очередь — падает по таймауту; тогда её просто запускают ещё раз.

begin;
set local lock_timeout = '3s';
set local statement_timeout = '60s';

-- ─── 1. Режим показа ─────────────────────────────────────────────────────
alter table public.projects
  add column if not exists client_views jsonb not null default '{}'::jsonb;

alter table public.projects drop constraint if exists projects_client_views_chk;
alter table public.projects add constraint projects_client_views_chk check (
  jsonb_typeof(client_views) = 'object'
  and coalesce(client_views->>'strategy', 'miro') in ('miro', 'pdf', 'none')
  and coalesce(client_views->>'smm', 'report') in ('report', 'pdf')
);

-- Режим раздела для правил доступа: клиенту projects закрыт. Отвечает только
-- про свой проект (клиент, своё агентство, суперадмин), про чужой — null.
create or replace function public.cl_view(pid uuid, key text)
returns text language sql stable security definer set search_path to 'public' as $$
  select case key
    when 'strategy' then coalesce(p.client_views->>'strategy', 'miro')
    when 'smm'      then coalesce(p.client_views->>'smm', 'report')
  end
  from projects p
  where p.id = pid and (p.client_id = auth.uid() or p.agency_id = my_agency() or is_super())
$$;
revoke all on function public.cl_view(uuid, text) from public, anon;
grant execute on function public.cl_view(uuid, text) to authenticated;

-- Смена режима одного раздела. Сливаем ключ на стороне базы: два сотрудника,
-- меняющие разные разделы, не затирают друг друга. Правила доступа — те же,
-- что у правки проекта (security invoker): нет права — ноль строк и null.
create or replace function public.prs_set_view(pid uuid, key text, val text)
returns jsonb language sql volatile security invoker set search_path to 'public' as $$
  update projects set client_views = client_views || jsonb_build_object(key, val)
   where id = pid and key in ('strategy', 'smm')
  returning client_views
$$;
revoke all on function public.prs_set_view(uuid, text, text) from public, anon;
grant execute on function public.prs_set_view(uuid, text, text) to authenticated;

-- Клиент читает проект через представление: добавляем колонку в конец.
-- security_barrier: условие клиента выполняется после фильтра «свой проект» —
-- подобранным условием нельзя выведать поля чужих проектов через ошибку.
-- (Параметров у боевого представления нет — сверено, терять нечего.)
create or replace view public.client_projects with (security_barrier = true) as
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

-- Путь файла строго «агентство/проект/раздел/имя.pdf»: строка не может
-- сослаться на файл другого раздела, проекта или агентства.
drop policy if exists prs_insert on public.project_presentations;
create policy prs_insert on public.project_presentations
  for insert with check (
    agency_id = my_agency()
    and exists (select 1 from projects p where p.id = project_id and p.agency_id = my_agency())
    and can_edit('projects') and can_see_project(project_id)
    and created_by = auth.uid()
    and storage_path ~ ('^' || my_agency()::text || '/' || project_id::text || '/' || section || '/[0-9]+_[a-z0-9]{8}\.pdf$')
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

-- Путь загрузки: «своё агентство / проект этого агентства в моей области /
-- раздел / имя.pdf». Иначе редактор мог бы класть файлы куда угодно.
create or replace function public.prs_path_ok(path text)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select coalesce((
    select can_see_project(p.id)
      from projects p
     where path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/(strategy|smm)/[0-9]+_[a-z0-9]{8}\.pdf$'
       and split_part(path, '/', 1) = my_agency()::text
       and p.agency_id = my_agency()
       and p.id::text = split_part(path, '/', 2)
  ), false)
$$;
revoke all on function public.prs_path_ok(text) from public, anon;
grant execute on function public.prs_path_ok(text) to authenticated;

-- Есть ли у файла строка — в обход правил: нужно, чтобы отличить «осиротевший»
-- файл (строка не записалась) от чужого, строку которого мне просто не видно.
create or replace function public.prs_path_taken(path text)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from project_presentations where storage_path = path)
$$;
revoke all on function public.prs_path_taken(text) from public, anon;
grant execute on function public.prs_path_taken(text) to authenticated;

drop policy if exists prs_obj_insert on storage.objects;
create policy prs_obj_insert on storage.objects
  for insert to authenticated with check (
    bucket_id = 'project-presentations'
    and can_edit('projects')
    and prs_path_ok(name)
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
--
-- Второе условие — свой файл без строки (загрузка оборвалась между файлом и
-- строкой): его автор может увидеть и удалить, чтобы корзина не копила сирот.
drop policy if exists prs_obj_select on storage.objects;
create policy prs_obj_select on storage.objects
  for select to authenticated using (
    bucket_id = 'project-presentations'
    and (
      exists (select 1 from public.project_presentations pp where pp.storage_path = objects.name)
      or (owner_id = auth.uid()::text and not prs_path_taken(name))
    )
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
    not (coalesce(kind = 'SMM', false) and is_client_of(project_id) and coalesce(cl_view(project_id, 'smm') = 'pdf', false))
  );

commit;

-- ─── Откат (вручную, если понадобится) ───────────────────────────────────
-- drop policy if exists reports_client_smm_mode on public.reports;
-- drop policy if exists miro_boards_client_read on public.miro_boards;
-- create policy miro_boards_client_read on public.miro_boards for select using
--   (client_visible AND is_client_of(project_id) AND (NOT cl_module_hidden(project_id, 'board'::text)));
-- Таблицу, корзину и колонку оставить: в них могут быть файлы агентств.
