-- Копии загруженных файлов в папке проекта на Google Диске.
--
-- Файл, загруженный в платформу, лежит в хранилище Supabase. Агентство хочет
-- видеть его и в папке проекта на Диске, в нужном разделе: бриф — в «БРИФ»,
-- PDF-отчёт — в «ОТЧЕТЫ» и так далее. Копирует функция google-drive
-- (action=sync_files) по расписанию, раз в минуту. Здесь — только очередь:
-- что скопировать, откуда и в какой раздел.
--
-- Очередь пополняют триггеры на тех таблицах, где платформа запоминает
-- загруженный файл. Триггер никогда не роняет запись пользователя: любая
-- ошибка внутри него глотается — копия на Диске не важнее самой загрузки.
--
-- Путь к файлу в таблицах задач, броней и брифа пишет браузер. Поэтому в
-- очередь попадает только файл, который на самом деле лежит в хранилище и
-- лежит в папке своего агентства (а для брифа — своего проекта): иначе можно
-- было бы вписать путь к чужому файлу и получить его копию на своём Диске.
-- Функция google-drive проверяет то же самое ещё раз перед копированием.

create table if not exists public.drive_sync_queue (
  id bigserial primary key,
  agency_id uuid not null references public.agencies(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  folder_key text not null,
  bucket text not null,
  path text not null,
  name text not null,
  status text not null default 'pending',
  attempts integer not null default 0,
  next_at timestamptz not null default now(),
  google_file_id text,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint drive_sync_queue_key_chk check (folder_key in ('brief', 'report', 'source', 'docs')),
  constraint drive_sync_queue_bucket_chk check (bucket in
    ('brief-files', 'project-presentations', 'project-docs', 'task-files', 'booking-files')),
  constraint drive_sync_queue_status_chk check (status in ('pending', 'done', 'skipped', 'failed')),
  constraint drive_sync_queue_uniq unique (bucket, path, project_id)
);
create index if not exists drive_sync_queue_todo on public.drive_sync_queue (next_at) where status = 'pending';

-- Очередь служебная: ни браузер, ни клиент её не читают и не пишут.
alter table public.drive_sync_queue enable row level security;
revoke all on public.drive_sync_queue from public, anon, authenticated;
revoke all on sequence public.drive_sync_queue_id_seq from public, anon, authenticated;
grant all on public.drive_sync_queue to service_role;
grant usage on sequence public.drive_sync_queue_id_seq to service_role;

/* Можно ли копировать этот файл в этот проект. Путь — как его строит платформа:
     brief-files            <проект>/<файл>           (баннеры брифа — не материалы)
     project-presentations  <агентство>/<проект>/<раздел>/<файл>
     project-docs           <агентство>/<проект>/<файл>
     task-files, booking-files  <агентство>/<файл>
   И файл должен действительно лежать в хранилище. */
create or replace function public._drive_path_ok(p_bucket text, p_path text, p_agency uuid, p_project uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select p_path is not null and p_agency is not null and p_project is not null
    and length(p_path) between 3 and 1024
    and p_path !~ '(^/|\.\.|\\|[\x01-\x1F\x7F])'
    and exists (select 1 from public.projects pr where pr.id = p_project and pr.agency_id = p_agency)
    and case p_bucket
      when 'brief-files' then p_path like p_project::text || '/%'
      when 'project-presentations' then p_path like p_agency::text || '/' || p_project::text || '/%'
      when 'project-docs' then p_path like p_agency::text || '/' || p_project::text || '/%'
      when 'task-files' then p_path like p_agency::text || '/%'
      when 'booking-files' then p_path like p_agency::text || '/%'
      else false end
    and exists (select 1 from storage.objects o where o.bucket_id = p_bucket and o.name = p_path)
$$;

/* Имя файла на Диске: то, что видел человек, без управляющих символов.
   Если у имени нет расширения, берём его из пути — иначе Диск не поймёт, чем открыть. */
create or replace function public._drive_file_name(p_name text, p_path text)
returns text language sql immutable set search_path to 'public' as $$
  with n as (
    select nullif(btrim(regexp_replace(coalesce(p_name, ''), '[\x01-\x1F\x7F/\\]+', ' ', 'g')), '') as nm,
           lower(substring(coalesce(p_path, '') from '\.([A-Za-z0-9]{1,8})$')) as ext
  )
  select left(
    case
      when nm is null then 'Файл' || coalesce('.' || ext, '')
      when ext is not null and lower(nm) not like '%.' || ext then nm || '.' || ext
      else nm end, 200)
  from n
$$;

create or replace function public._drive_enqueue(p_agency uuid, p_project uuid, p_key text, p_bucket text, p_path text, p_name text)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if not public._drive_path_ok(p_bucket, p_path, p_agency, p_project) then return; end if;
  insert into public.drive_sync_queue (agency_id, project_id, folder_key, bucket, path, name)
  values (p_agency, p_project, p_key, p_bucket, p_path, public._drive_file_name(p_name, p_path))
  on conflict (bucket, path, project_id) do nothing;
exception when others then
  null;   -- копия на Диске не должна мешать загрузке
end $$;

/* Файлы из списка вложений (задачи, брони): [{type:'file', path, name}, …]. */
create or replace function public._drive_enqueue_list(p_agency uuid, p_project uuid, p_bucket text, p_list jsonb)
returns void language plpgsql security definer set search_path to 'public' as $$
declare a jsonb;
begin
  if p_list is null or jsonb_typeof(p_list) <> 'array' then return; end if;
  for a in select value from jsonb_array_elements(p_list) loop
    if jsonb_typeof(a) = 'object' and coalesce(a->>'type', 'file') = 'file' and jsonb_typeof(a->'path') = 'string' then
      perform public._drive_enqueue(p_agency, p_project, 'source', p_bucket, a->>'path', a->>'name');
    end if;
  end loop;
exception when others then
  null;
end $$;

/* Файлы в ответах брифа: {<вопрос>: {path, name, …}}. Бывает и список файлов. */
create or replace function public._drive_enqueue_brief(p_project uuid, p_answers jsonb)
returns void language plpgsql security definer set search_path to 'public' as $$
declare v jsonb; f jsonb; ag uuid;
begin
  if p_answers is null or jsonb_typeof(p_answers) <> 'object' then return; end if;
  select agency_id into ag from public.projects where id = p_project;
  if ag is null then return; end if;
  for v in select value from jsonb_each(p_answers) loop
    for f in select x from jsonb_array_elements(case jsonb_typeof(v) when 'array' then v else jsonb_build_array(v) end) x loop
      if jsonb_typeof(f) = 'object' and jsonb_typeof(f->'path') = 'string' then
        perform public._drive_enqueue(ag, p_project, 'brief', 'brief-files', f->>'path', f->>'name');
      end if;
    end loop;
  end loop;
exception when others then
  null;
end $$;

-- ─── триггеры ───
create or replace function public.trg_drive_presentation() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  /* PDF во вкладке «Бриф» — это документы паспорта проекта, им место в брифе.
     SMM-отчёты и презентации стратегии — в отчётах. */
  perform public._drive_enqueue(new.agency_id, new.project_id,
    case when new.section = 'passport' then 'brief' else 'report' end,
    'project-presentations', new.storage_path, new.title);
  return null;
exception when others then
  return null;
end $$;

create or replace function public.trg_drive_document() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  -- Собранные из шаблона договоры живут в Google Документах и в хранилище не лежат.
  if new.storage_path is not null then
    perform public._drive_enqueue(new.agency_id, new.project_id, 'docs', 'project-docs', new.storage_path, new.title);
  end if;
  return null;
exception when others then
  return null;
end $$;

create or replace function public.trg_drive_brief() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if tg_op = 'UPDATE' and new.answers is not distinct from old.answers then return null; end if;
  if new.answers is null or new.answers::text not like '%"path"%' then return null; end if;
  begin
    perform public._drive_enqueue_brief(new.project_id, new.answers);
  exception when others then null;
  end;
  return null;
end $$;

create or replace function public.trg_drive_task() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare ag uuid;
begin
  /* Задачи обновляются постоянно (таймер, статус). Без вложений-файлов выходим
     сразу, ещё до блока с перехватом ошибок — он стоит подтранзакцию. */
  if tg_op = 'UPDATE' and new.attachments is not distinct from old.attachments then return null; end if;
  if new.attachments is null or new.attachments::text not like '%"path"%' then return null; end if;
  begin
    select agency_id into ag from public.projects where id = new.project_id;
    perform public._drive_enqueue_list(ag, new.project_id, 'task-files', new.attachments);
  exception when others then null;
  end;
  return null;
end $$;

create or replace function public.trg_drive_booking() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if new.project_id is null then return null; end if;
  if tg_op = 'UPDATE' and new.attachments is not distinct from old.attachments
     and new.project_id is not distinct from old.project_id then return null; end if;
  if new.attachments is null or new.attachments::text not like '%"path"%' then return null; end if;
  begin
    perform public._drive_enqueue_list(new.agency_id, new.project_id, 'booking-files', new.attachments);
  exception when others then null;
  end;
  return null;
end $$;

drop trigger if exists trg_drive_sync on public.project_presentations;
create trigger trg_drive_sync after insert on public.project_presentations
  for each row execute function public.trg_drive_presentation();
drop trigger if exists trg_drive_sync on public.project_documents;
create trigger trg_drive_sync after insert on public.project_documents
  for each row execute function public.trg_drive_document();
drop trigger if exists trg_drive_sync on public.project_briefs;
create trigger trg_drive_sync after insert or update on public.project_briefs
  for each row execute function public.trg_drive_brief();
drop trigger if exists trg_drive_sync on public.project_tasks;
create trigger trg_drive_sync after insert or update on public.project_tasks
  for each row execute function public.trg_drive_task();
drop trigger if exists trg_drive_sync on public.bookings;
create trigger trg_drive_sync after insert or update on public.bookings
  for each row execute function public.trg_drive_booking();

/* Следующая порция для копирования. Берём только агентства с подключённым
   Google: у остальных файлы подождут подключения. Строку сразу «занимаем»
   на 10 минут — два одновременных запуска не скопируют один файл дважды. */
create or replace function public.drive_sync_claim(p_limit integer default 8)
returns setof public.drive_sync_queue
language plpgsql security definer set search_path to 'public' as $$
begin
  return query
  update public.drive_sync_queue q
     set attempts = q.attempts + 1, next_at = now() + interval '10 minutes', updated_at = now()
   where q.id in (
     select x.id from public.drive_sync_queue x
      where x.status = 'pending' and x.next_at <= now()
        and exists (select 1 from public.google_accounts g where g.agency_id = x.agency_id and g.status = 'active')
      order by x.created_at
      limit greatest(1, least(coalesce(p_limit, 8), 50))
      for update skip locked)
  returning q.*;
end $$;

/* Есть ли работа для расписания: файлы, которые пора копировать, или таблицы,
   которые ещё не лежат в «ТАБЛИЦЫ». Расписание зовёт google-drive раз в минуту
   только тогда, когда это правда, — пустые вызовы ничего не стоят базе и Google. */
create or replace function public.drive_sync_due()
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (
      select 1 from public.drive_sync_queue q
       where q.status = 'pending' and q.next_at <= now()
         and exists (select 1 from public.google_accounts g where g.agency_id = q.agency_id and g.status = 'active'))
    or exists (
      select 1 from public.google_links s
        join public.google_links f on f.agency_id = s.agency_id and f.kind = 'folder' and f.entity_type = 'subfolder'
                                  and f.entity_id = split_part(s.entity_id, ':', 1) || ':sheets'
        join public.google_accounts g on g.agency_id = s.agency_id and g.status = 'active'
       where s.kind = 'sheet' and s.entity_type = 'cp_book'
         and ((s.meta->>'folder') is distinct from f.google_id or (s.meta->>'folder_file') is distinct from s.google_id))
$$;

-- Внутренние функции браузеру не нужны: доступны только серверу.
revoke all on function public.drive_sync_due() from public, anon, authenticated;
revoke all on function public._drive_path_ok(text, text, uuid, uuid) from public, anon, authenticated;
revoke all on function public._drive_file_name(text, text) from public, anon, authenticated;
revoke all on function public._drive_enqueue(uuid, uuid, text, text, text, text) from public, anon, authenticated;
revoke all on function public._drive_enqueue_list(uuid, uuid, text, jsonb) from public, anon, authenticated;
revoke all on function public._drive_enqueue_brief(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.drive_sync_claim(integer) from public, anon, authenticated;
grant execute on function public.drive_sync_claim(integer) to service_role;
revoke all on function public.trg_drive_presentation() from public, anon, authenticated;
revoke all on function public.trg_drive_document() from public, anon, authenticated;
revoke all on function public.trg_drive_brief() from public, anon, authenticated;
revoke all on function public.trg_drive_task() from public, anon, authenticated;
revoke all on function public.trg_drive_booking() from public, anon, authenticated;

-- ─── то, что загрузили до этой миграции ───
-- Только живые проекты: закрытые на Диск не тащим. Повтор безопасен — on conflict.
do $$
declare r record;
begin
  for r in select p.agency_id, p.project_id, p.section, p.storage_path, p.title
             from public.project_presentations p join public.projects pr on pr.id = p.project_id
            where coalesce(pr.status, '') not in ('done', 'archived', 'closed', 'cancelled') loop
    perform public._drive_enqueue(r.agency_id, r.project_id,
      case when r.section = 'passport' then 'brief' else 'report' end, 'project-presentations', r.storage_path, r.title);
  end loop;
  for r in select d.agency_id, d.project_id, d.storage_path, d.title
             from public.project_documents d join public.projects pr on pr.id = d.project_id
            where d.storage_path is not null and coalesce(pr.status, '') not in ('done', 'archived', 'closed', 'cancelled') loop
    perform public._drive_enqueue(r.agency_id, r.project_id, 'docs', 'project-docs', r.storage_path, r.title);
  end loop;
  for r in select b.project_id, b.answers
             from public.project_briefs b join public.projects pr on pr.id = b.project_id
            where coalesce(pr.status, '') not in ('done', 'archived', 'closed', 'cancelled') loop
    perform public._drive_enqueue_brief(r.project_id, r.answers);
  end loop;
  for r in select pr.agency_id, t.project_id, t.attachments
             from public.project_tasks t join public.projects pr on pr.id = t.project_id
            where t.attachments::text like '%"path"%' and coalesce(pr.status, '') not in ('done', 'archived', 'closed', 'cancelled') loop
    perform public._drive_enqueue_list(r.agency_id, r.project_id, 'task-files', r.attachments);
  end loop;
  for r in select b.agency_id, b.project_id, b.attachments
             from public.bookings b join public.projects pr on pr.id = b.project_id
            where b.attachments::text like '%"path"%' and coalesce(pr.status, '') not in ('done', 'archived', 'closed', 'cancelled') loop
    perform public._drive_enqueue_list(r.agency_id, r.project_id, 'booking-files', r.attachments);
  end loop;
end $$;
