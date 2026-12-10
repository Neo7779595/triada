-- Откуда собран SMM-отчёт: ссылка на Google Таблицу — только для агентства.
--
-- SMM-отчёт можно собрать из контент-плана проекта (Google Таблица с доступом
-- «Все, у кого есть ссылка — Читатель»). Сам отчёт (reports.payload) клиент
-- читает целиком, поэтому ссылку на таблицу в него класть нельзя: по ней
-- клиент открыл бы весь план — будущие посты, служебные колонки, другие листы.
-- Даты периода остаются в payload.source, а идентификатор таблицы — здесь.
--
-- Видят и правят строки сотрудники агентства проекта с теми же правами, что
-- и сам отчёт (reports_read / reports_write); клиента в правилах нет вовсе.
-- Строка живёт вместе с отчётом и проектом (on delete cascade).

begin;
set local lock_timeout = '3s';
set local statement_timeout = '60s';

create table if not exists public.report_sources (
  report_id  uuid primary key references public.reports(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  sheet_id   text not null check (sheet_id ~ '^[A-Za-z0-9_-]{20,200}$'),
  gid        bigint check (gid is null or (gid >= 0 and gid < 1000000000000)),
  updated_at timestamptz not null default now()
);
create index if not exists report_sources_project_idx on public.report_sources (project_id, updated_at desc);

alter table public.report_sources enable row level security;

drop policy if exists report_sources_super_all on public.report_sources;
create policy report_sources_super_all on public.report_sources
  for all using (is_super()) with check (is_super());

-- Чтение — как у отчётов для сотрудников: своё агентство, право смотреть
-- проекты и доступ к этому проекту. Строка действует, пока отчёт в том же
-- проекте: перенесли отчёт — старая команда ссылку больше не видит.
drop policy if exists report_sources_read on public.report_sources;
create policy report_sources_read on public.report_sources
  for select using (
    exists (select 1 from projects p
             where p.id = report_sources.project_id
               and p.agency_id = my_agency()
               and can_view('projects'))
    and can_see_project(project_id)
    and exists (select 1 from reports r
                 where r.id = report_sources.report_id
                   and r.project_id = report_sources.project_id)
  );

-- Запись — как у отчётов: своё агентство и право править проекты. Отчёт
-- обязан принадлежать тому же проекту: чужой отчёт не привязать.
drop policy if exists report_sources_write on public.report_sources;
create policy report_sources_write on public.report_sources
  for all using (
    exists (select 1 from projects p
             where p.id = report_sources.project_id
               and p.agency_id = my_agency()
               and can_edit('projects'))
    and can_see_project(project_id)
    and exists (select 1 from reports r
                 where r.id = report_sources.report_id
                   and r.project_id = report_sources.project_id)
  ) with check (
    exists (select 1 from projects p
             where p.id = report_sources.project_id
               and p.agency_id = my_agency()
               and can_edit('projects'))
    and can_see_project(project_id)
    and exists (select 1 from reports r
                 where r.id = report_sources.report_id
                   and r.project_id = report_sources.project_id)
  );

-- Только то, что нужно через API: TRUNCATE и прочее из прав по умолчанию
-- обходило бы правила строк.
revoke all on public.report_sources from anon, authenticated;
grant select, insert, update, delete on public.report_sources to authenticated;

commit;
