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
-- очередь попадает только файл, который на самом деле лежит в хранилище, в
-- папке своего агентства (для брифа, презентаций и договоров — своего
-- проекта), а файл задачи или брони — ещё и загруженный тем, кто его
-- прикрепляет. Иначе можно было бы вписать путь к чужому файлу и получить
-- его копию в папке проекта, открытой всей его команде. Функция google-drive
-- проверяет путь ещё раз перед копированием.

create table if not exists public.drive_sync_queue (
  id bigserial primary key,
  agency_id uuid not null references public.agencies(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  folder_key text not null,
  bucket text not null,
  path text not null,
  name text not null,
  size_bytes bigint,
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
-- если очередь уже заводилась ранней версией этой миграции
alter table public.drive_sync_queue add column if not exists size_bytes bigint;
drop function if exists public._drive_enqueue_list(uuid, uuid, text, jsonb);
create index if not exists drive_sync_queue_todo on public.drive_sync_queue (agency_id, created_at) where status = 'pending';

-- Очередь служебная: ни браузер, ни клиент её не читают и не пишут.
alter table public.drive_sync_queue enable row level security;
revoke all on public.drive_sync_queue from public, anon, authenticated;
revoke all on sequence public.drive_sync_queue_id_seq from public, anon, authenticated;
grant all on public.drive_sync_queue to service_role;
grant usage on sequence public.drive_sync_queue_id_seq to service_role;

/* Ключ, по которому расписание зовёт копирование. Живёт только в базе:
   расписание берёт его отсюда, google-drive сверяет через drive_sync_key_ok.
   Ни в коде, ни в переменных окружения его нет, наружу он не отдаётся. */
create table if not exists public.drive_sync_secret (
  id integer primary key default 1 check (id = 1),
  key text not null
);
alter table public.drive_sync_secret enable row level security;
revoke all on public.drive_sync_secret from public, anon, authenticated, service_role;
insert into public.drive_sync_secret (id, key)
values (1, replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''))
on conflict (id) do nothing;

create or replace function public.drive_sync_key_ok(p_key text)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select coalesce(length(p_key) >= 32 and p_key = (select key from public.drive_sync_secret where id = 1), false)
$$;

/* Можно ли копировать этот файл в этот проект. Путь — как его строит платформа:
     brief-files            <проект>/<файл>           (баннеры брифа — не материалы)
     project-presentations  <агентство>/<проект>/<раздел>/<файл>
     project-docs           <агентство>/<проект>/<файл>
     task-files, booking-files  <агентство>/<файл>
   Символы — только те, из которых платформа сама собирает путь: латиница,
   цифры, точка, дефис, подчёркивание; часть пути не начинается с точки, так
   что «..» и скрытых частей не бывает. Никаких %, ?, # — такой путь при
   скачивании мог бы указать на другой файл. Закрытый проект не трогаем.
   И файл должен действительно лежать в хранилище. */
create or replace function public._drive_path_ok(p_bucket text, p_path text, p_agency uuid, p_project uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select p_path is not null and p_agency is not null and p_project is not null
    and length(p_path) between 3 and 512
    and p_path ~ '^[A-Za-z0-9_-][A-Za-z0-9._-]*(/[A-Za-z0-9_-][A-Za-z0-9._-]*)+$'
    and exists (select 1 from public.projects pr where pr.id = p_project and pr.agency_id = p_agency
                  and coalesce(pr.status, '') not in ('done', 'archived', 'closed', 'cancelled'))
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
   Если у имени нет расширения, берём его из пути — иначе Диск не поймёт, чем
   открыть. Длинное имя укорачиваем по основе, расширение сохраняем. */
create or replace function public._drive_file_name(p_name text, p_path text)
returns text language sql immutable set search_path to 'public' as $$
  with n as (
    select nullif(btrim(regexp_replace(coalesce(p_name, ''), '[\x01-\x1F\x7F/\\]+', ' ', 'g')), '') as nm,
           lower(substring(coalesce(p_path, '') from '\.([A-Za-z0-9]{1,8})$')) as ext
  ), b as (
    select case
             when nm is null then 'Файл'
             when ext is not null and lower(nm) like '%.' || ext then left(nm, length(nm) - length(ext) - 1)
             else nm end as base,
           ext
      from n
  )
  select left(base, case when ext is null then 200 else 190 end) || coalesce('.' || ext, '') from b
$$;

/* Файл — в очередь. Не больше 2000 ждущих файлов на агентство: очередь не
   должна расти без предела, что бы ни случилось. */
create or replace function public._drive_enqueue(p_agency uuid, p_project uuid, p_key text, p_bucket text, p_path text, p_name text)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if not public._drive_path_ok(p_bucket, p_path, p_agency, p_project) then return; end if;
  if (select count(*) from public.drive_sync_queue q where q.agency_id = p_agency and q.status = 'pending') >= 2000 then return; end if;
  insert into public.drive_sync_queue (agency_id, project_id, folder_key, bucket, path, name, size_bytes)
  values (p_agency, p_project, p_key, p_bucket, p_path, public._drive_file_name(p_name, p_path),
          (select case when (o.metadata->>'size') ~ '^[0-9]{1,15}$' then (o.metadata->>'size')::bigint end
             from storage.objects o where o.bucket_id = p_bucket and o.name = p_path limit 1))
  on conflict (bucket, path, project_id) do nothing;
exception when others then
  null;   -- копия на Диске не должна мешать загрузке
end $$;

/* Файлы из списка вложений (задачи, брони): [{type:'file', path, name}, …].
   p_old — вложения до правки: уже прикреплённое заново не проверяем.
   Новый файл копируем, только если его загрузил тот, кто прикрепляет:
   путь к чужому файлу агентства (другого проекта) вписать нельзя. Запись без
   вошедшего человека (бот, сервер) доверия не получает — такие файлы не копируем.
   p_backfill — перенос старых файлов: автора на момент прикрепления уже не
   узнать, поэтому берём файл, только если его загрузил кто-то из команды
   проекта (участник, ведущий, владелец или директор агентства) или автор неизвестен. */
create or replace function public._drive_enqueue_list(p_agency uuid, p_project uuid, p_bucket text, p_list jsonb,
  p_old jsonb default null, p_backfill boolean default false)
returns void language plpgsql security definer set search_path to 'public' as $$
declare a jsonb; me uuid := auth.uid(); n integer := 0; up text;
begin
  if p_list is null or jsonb_typeof(p_list) <> 'array' then return; end if;
  for a in select value from jsonb_array_elements(p_list) loop
    n := n + 1;
    exit when n > 50;
    if jsonb_typeof(a) = 'object' and coalesce(a->>'type', 'file') = 'file' and jsonb_typeof(a->'path') = 'string' then
      if p_old is not null and jsonb_typeof(p_old) = 'array'
         and exists (select 1 from jsonb_array_elements(p_old) o where o->>'path' = a->>'path') then
        continue;
      end if;
      select o.owner_id into up from storage.objects o where o.bucket_id = p_bucket and o.name = a->>'path' limit 1;
      if p_backfill then
        if up is not null and not exists (
             select 1 from public.profiles pf
              where pf.id::text = up and pf.agency_id = p_agency and pf.archived_at is null
                and (pf.role in ('agency_owner', 'superadmin') or coalesce(pf.is_director, false)
                     or pf.id in (select pm.member_id from public.project_members pm where pm.project_id = p_project)
                     or pf.id = (select pr.lead_id from public.projects pr where pr.id = p_project))) then
          continue;
        end if;
      elsif me is null or up is distinct from me::text then
        continue;
      end if;
      perform public._drive_enqueue(p_agency, p_project, 'source', p_bucket, a->>'path', a->>'name');
    end if;
  end loop;
exception when others then
  null;
end $$;

/* Файлы в ответах брифа. Ответы хранятся по брифам: {<бриф>: {<вопрос>: {path, name}}},
   в старых проектах — сразу {<вопрос>: {path, name}}; бывает и список файлов.
   Обходим на три уровня вглубь. Путь обязан начинаться с папки этого проекта. */
create or replace function public._drive_enqueue_brief(p_project uuid, p_answers jsonb)
returns void language plpgsql security definer set search_path to 'public' as $$
declare f jsonb; ag uuid; n integer := 0;
begin
  if p_answers is null or jsonb_typeof(p_answers) <> 'object' then return; end if;
  select agency_id into ag from public.projects where id = p_project;
  if ag is null then return; end if;
  for f in
    with recursive walk(v, depth) as (
      select p_answers, 0
      union all
      select c.value, w.depth + 1
        from walk w
        cross join lateral (
          select e.value from jsonb_each(case when jsonb_typeof(w.v) = 'object' then w.v else '{}'::jsonb end) e
          union all
          select x.value from jsonb_array_elements(case when jsonb_typeof(w.v) = 'array' then w.v else '[]'::jsonb end) x
        ) c
       where w.depth < 3 and coalesce(jsonb_typeof(w.v->'path'), '') <> 'string'   -- файл — лист, глубже не идём
    )
    select v from walk where jsonb_typeof(v) = 'object' and jsonb_typeof(v->'path') = 'string'
  loop
    n := n + 1;
    exit when n > 100;
    perform public._drive_enqueue(ag, p_project, 'brief', 'brief-files', f->>'path', f->>'name');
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
    perform public._drive_enqueue_list(ag, new.project_id, 'task-files', new.attachments,
      case when tg_op = 'UPDATE' and new.project_id is not distinct from old.project_id then old.attachments end);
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
    /* Бронь перенесли в другой проект — вложения для него новые: копируем
       только то, что загрузил сам переносящий. */
    perform public._drive_enqueue_list(new.agency_id, new.project_id, 'booking-files', new.attachments,
      case when tg_op = 'UPDATE' and new.project_id is not distinct from old.project_id then old.attachments end);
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
   Google: у остальных файлы подождут подключения. По очереди от каждого
   агентства — одно большое агентство не задерживает остальные. Строку сразу
   «занимаем» на 10 минут: два одновременных запуска не скопируют файл дважды.
   Строку, на которой сервер падал восемь раз подряд (не успев записать итог),
   больше не выдаём — помечаем проваленной, чтобы она не срывала всю порцию. */
create or replace function public.drive_sync_claim(p_limit integer default 8)
returns setof public.drive_sync_queue
language plpgsql security definer set search_path to 'public' as $$
begin
  update public.drive_sync_queue
     set status = 'failed', last_error = coalesce(last_error, 'не удалось за восемь попыток'), updated_at = now()
   where status = 'pending' and attempts >= 8 and next_at <= now();

  return query
  update public.drive_sync_queue q
     set attempts = q.attempts + 1, next_at = now() + interval '10 minutes', updated_at = now(),
         /* Размер — на момент копирования: файл могли перезаписать после постановки в очередь. */
         size_bytes = (select case when (o.metadata->>'size') ~ '^[0-9]{1,15}$' then (o.metadata->>'size')::bigint end
                         from storage.objects o where o.bucket_id = q.bucket and o.name = q.path limit 1)
   where q.id in (
     select x.id from (
       select y.id, y.created_at,
              row_number() over (partition by y.agency_id order by y.created_at, y.id) as rn
         from public.drive_sync_queue y
        where y.status = 'pending' and y.next_at <= now() and y.attempts < 8
          and exists (select 1 from public.google_accounts g where g.agency_id = y.agency_id and g.status = 'active')
     ) x
      order by x.rn, x.created_at, x.id
      limit greatest(1, least(coalesce(p_limit, 8), 50)))
     and q.status = 'pending' and q.next_at <= now()
  returning q.*;
end $$;

/* Таблицы проектов, которые ещё не лежат в «ТАБЛИЦЫ» (google-sheets заводит
   их в корне папки проекта). Порция — для google-drive; после пяти неудачных
   переносов таблицу больше не трогаем, чтобы не биться о неё каждую минуту. */
create or replace function public.drive_sheets_todo(p_limit integer default 10)
returns table (link_id uuid, agency_id uuid, sheet_id text, folder_id text)
language sql stable security definer set search_path to 'public' as $$
  select s.id, s.agency_id, s.google_id, f.google_id
    from public.google_links s
    join public.google_links f on f.agency_id = s.agency_id and f.kind = 'folder' and f.entity_type = 'subfolder'
                              and f.entity_id = split_part(s.entity_id, ':', 1) || ':sheets'
    join public.google_accounts g on g.agency_id = s.agency_id and g.status = 'active'
   where s.kind = 'sheet' and s.entity_type = 'cp_book'
     and s.google_id is not null and f.google_id is not null
     and coalesce(nullif(s.meta->>'move_fail', '')::int, 0) < 5
     and ((s.meta->>'folder') is distinct from f.google_id or (s.meta->>'folder_file') is distinct from s.google_id)
   order by s.updated_at nulls first
   limit greatest(1, least(coalesce(p_limit, 10), 50))
$$;

/* Итог переноса таблицы — дописываем в meta, не затирая то, что туда пишет google-sheets. */
create or replace function public.drive_sheet_mark(p_link uuid, p_folder text, p_file text, p_ok boolean)
returns void language sql security definer set search_path to 'public' as $$
  update public.google_links
     set meta = coalesce(meta, '{}'::jsonb) || case when p_ok
           then jsonb_build_object('folder', p_folder, 'folder_file', p_file, 'move_fail', 0)
           else jsonb_build_object('move_fail', coalesce(nullif(meta->>'move_fail', '')::int, 0) + 1) end
   where id = p_link and kind = 'sheet'
$$;

/* Есть ли работа для расписания: файлы, которые пора копировать, или таблицы,
   которые ещё не лежат в «ТАБЛИЦЫ». Расписание зовёт google-drive раз в минуту
   только тогда, когда это правда, — пустые вызовы ничего не стоят базе и Google. */
create or replace function public.drive_sync_due()
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (
      select 1 from public.drive_sync_queue q
       where q.status = 'pending' and q.next_at <= now() and q.attempts < 8
         and exists (select 1 from public.google_accounts g where g.agency_id = q.agency_id and g.status = 'active'))
    or exists (select 1 from public.drive_sheets_todo(1))
$$;

/* Что уже загружено в платформу до появления очереди — один раз в очередь.
   Файлы задач и броней — только загруженные командой проекта (см. p_backfill
   в _drive_enqueue_list). Повтор безопасен. */
create or replace function public._drive_backfill()
returns void language plpgsql security definer set search_path to 'public' as $$
declare r record;
begin
  for r in select p.agency_id, p.project_id, p.section, p.storage_path, p.title from public.project_presentations p loop
    perform public._drive_enqueue(r.agency_id, r.project_id,
      case when r.section = 'passport' then 'brief' else 'report' end, 'project-presentations', r.storage_path, r.title);
  end loop;
  for r in select d.agency_id, d.project_id, d.storage_path, d.title from public.project_documents d where d.storage_path is not null loop
    perform public._drive_enqueue(r.agency_id, r.project_id, 'docs', 'project-docs', r.storage_path, r.title);
  end loop;
  for r in select b.project_id, b.answers from public.project_briefs b where b.answers::text like '%"path"%' loop
    perform public._drive_enqueue_brief(r.project_id, r.answers);
  end loop;
  for r in select pr.agency_id, t.project_id, t.attachments
             from public.project_tasks t join public.projects pr on pr.id = t.project_id
            where t.attachments::text like '%"path"%' loop
    perform public._drive_enqueue_list(r.agency_id, r.project_id, 'task-files', r.attachments, null, true);
  end loop;
  for r in select b.agency_id, b.project_id, b.attachments from public.bookings b
            where b.project_id is not null and b.attachments::text like '%"path"%' loop
    perform public._drive_enqueue_list(r.agency_id, r.project_id, 'booking-files', r.attachments, null, true);
  end loop;
end $$;

-- Внутренние функции браузеру не нужны: доступны только серверу.
revoke all on function public.drive_sync_due() from public, anon, authenticated;
revoke all on function public.drive_sync_key_ok(text) from public, anon, authenticated;
grant execute on function public.drive_sync_key_ok(text) to service_role;
revoke all on function public._drive_path_ok(text, text, uuid, uuid) from public, anon, authenticated;
revoke all on function public._drive_file_name(text, text) from public, anon, authenticated;
revoke all on function public._drive_enqueue(uuid, uuid, text, text, text, text) from public, anon, authenticated;
revoke all on function public._drive_enqueue_list(uuid, uuid, text, jsonb, jsonb, boolean) from public, anon, authenticated;
revoke all on function public._drive_enqueue_brief(uuid, jsonb) from public, anon, authenticated;
revoke all on function public._drive_backfill() from public, anon, authenticated;
revoke all on function public.drive_sync_claim(integer) from public, anon, authenticated;
grant execute on function public.drive_sync_claim(integer) to service_role;
revoke all on function public.drive_sheets_todo(integer) from public, anon, authenticated;
grant execute on function public.drive_sheets_todo(integer) to service_role;
revoke all on function public.drive_sheet_mark(uuid, text, text, boolean) from public, anon, authenticated;
grant execute on function public.drive_sheet_mark(uuid, text, text, boolean) to service_role;
revoke all on function public.trg_drive_presentation() from public, anon, authenticated;
revoke all on function public.trg_drive_document() from public, anon, authenticated;
revoke all on function public.trg_drive_brief() from public, anon, authenticated;
revoke all on function public.trg_drive_task() from public, anon, authenticated;
revoke all on function public.trg_drive_booking() from public, anon, authenticated;

select public._drive_backfill();
