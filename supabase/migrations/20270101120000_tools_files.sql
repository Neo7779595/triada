-- «Инструменты»: файлы рядом со ссылками (макет утверждён владельцем 01.01.2027).
--   * Файл лежит в закрытом хранилище tool-files, в карточке — его путь, имя и размер. Видео нельзя: ни по расширению, ни по типу.
--   * Кто видит карточку, тот и читает файл: правило хранилища спрашивает саму таблицу tools, а её закрывает tools_access. Запертая паролем
--     карточка пути не отдаёт, пока пароль не введён; файл по угаданному пути тоже не отдастся.
--   * Чужой файл к своей карточке не привязать: привязывает только тот, кто его загрузил, и один файл — одна карточка.
--   * На агентство — 300 МБ: бесплатное хранилище одно на всех (1 ГБ), одно агентство не должно занять его целиком. Один файл — до 50 МБ.
--   * tools_add — карточка вместе с доступом одним действием: закрытый файл не виден команде ни секунды.
-- Повторный запуск не падает.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '60s';

alter table public.tools add column if not exists file_path text, add column if not exists file_name text, add column if not exists file_size bigint;
alter table public.tools drop constraint if exists tools_file_ok;
alter table public.tools add constraint tools_file_ok check (
  (file_path is null and file_name is null and file_size is null)
  or (file_path is not null and file_name is not null and file_size is not null and agency_id is not null
      and file_path ~ ('^' || agency_id::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(pdf|xlsx|xls|csv|ods|docx|doc|odt|rtf|txt|md|pptx|ppt|odp|key|html|htm|jpg|jpeg|png|webp|gif|svg|zip)$')
      and char_length(file_name) between 1 and 200 and file_size between 1 and 52428800));
create unique index if not exists tools_file_one on public.tools (file_path) where file_path is not null;
comment on column public.tools.file_path is 'Файл в хранилище tool-files: агентство/номер.расширение. Пусто — карточка со ссылкой';

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('tool-files', 'tool-files', false, 52428800, array['application/pdf', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/vnd.ms-excel', 'text/csv', 'application/vnd.oasis.opendocument.spreadsheet', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/msword', 'application/vnd.oasis.opendocument.text', 'application/rtf', 'text/plain', 'text/markdown', 'application/vnd.openxmlformats-officedocument.presentationml.presentation', 'application/vnd.ms-powerpoint', 'application/vnd.oasis.opendocument.presentation', 'application/vnd.apple.keynote', 'text/html', 'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml', 'application/zip'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- файл привязан к карточке? В обход правил: иначе чужую закрытую карточку приняли бы за её отсутствие
create or replace function public.tool_file_taken(p_path text) returns boolean language sql stable security definer set search_path to 'public', 'pg_temp' as $$
  select exists (select 1 from public.tools t where t.file_path = p_path) $$;

-- сколько занято и какие свои файлы остались без карточки дольше суток (кабинет их убирает перед загрузкой)
create or replace function public.tool_files_room() returns jsonb language plpgsql stable security definer set search_path to 'public', 'pg_temp' as $$
declare ag uuid := public.my_agency(); r jsonb;
begin
  if ag is null or not public.can_edit('tools') then raise exception 'tool_files_denied' using errcode = '42501'; end if;
  select jsonb_build_object('used', coalesce(sum(coalesce((o.metadata->>'size')::bigint, 0)), 0), 'cap', 314572800,
           'drop', coalesce(jsonb_agg(o.name) filter (where o.created_at < now() - interval '1 day' and not public.tool_file_taken(o.name)), '[]'))
    into r from storage.objects o where o.bucket_id = 'tool-files' and o.name like ag::text || '/%';
  return r;
end $$;

create or replace function public.tool_file_path_ok(p_path text) returns boolean language sql stable security definer set search_path to 'public', 'pg_temp' as $$
  select coalesce(public.my_agency() is not null and p_path ~ ('^' || public.my_agency()::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(pdf|xlsx|xls|csv|ods|docx|doc|odt|rtf|txt|md|pptx|ppt|odp|key|html|htm|jpg|jpeg|png|webp|gif|svg|zip)$')
    and (select coalesce(sum(coalesce((o.metadata->>'size')::bigint, 0)), 0) < 314572800 from storage.objects o where o.bucket_id = 'tool-files' and o.name like public.my_agency()::text || '/%'), false) $$;

drop policy if exists tool_files_insert on storage.objects;
create policy tool_files_insert on storage.objects for insert to authenticated with check (bucket_id = 'tool-files' and (select public.can_edit('tools')) and public.tool_file_path_ok(name));
-- читает тот, кому таблица tools отдаёт эту карточку (подзапрос идёт с правами спрашивающего); свой файл без карточки видит загрузивший
drop policy if exists tool_files_select on storage.objects;
create policy tool_files_select on storage.objects for select to authenticated using (
  bucket_id = 'tool-files' and (exists (select 1 from public.tools t where t.file_path = objects.name)
    or ((storage.foldername(name))[1] = (select public.my_agency())::text and (select public.can_edit('tools')) and not public.tool_file_taken(name))));
-- удалить можно только файл без карточки: сначала карточка, потом файл
drop policy if exists tool_files_delete on storage.objects;
create policy tool_files_delete on storage.objects for delete to authenticated using (
  bucket_id = 'tool-files' and (storage.foldername(name))[1] = (select public.my_agency())::text and (select public.can_edit('tools')) and not public.tool_file_taken(name));

-- привязать можно только загруженный файл и только свой; размер берём у хранилища, а не со слов кабинета
create or replace function public._tools_file() returns trigger language plpgsql volatile security definer set search_path to 'public', 'pg_temp' as $$
declare o record;
begin
  if new.file_path is null or (tg_op = 'UPDATE' and new.file_path is not distinct from old.file_path) then return new; end if;
  select x.owner_id, (x.metadata->>'size')::bigint as size into o from storage.objects x where x.bucket_id = 'tool-files' and x.name = new.file_path;
  if not found or (auth.uid() is not null and o.owner_id is distinct from auth.uid()::text) then raise exception 'tool_file_missing' using errcode = 'P0002'; end if;
  new.file_size := coalesce(o.size, new.file_size);
  return new;
end $$;
drop trigger if exists tools_file on public.tools;
create trigger tools_file before insert or update of file_path on public.tools for each row execute function public._tools_file();

-- карточка и её доступ одним действием. Права — того, кто вызывает: правила таблицы и tools_access_set решают сами
create or replace function public.tools_add(p_card jsonb, p_mode text default 'cat', p_people uuid[] default '{}', p_pass text default 'cat', p_password text default null) returns uuid
language plpgsql volatile security invoker set search_path to 'public', 'pg_temp' as $$
declare nid uuid := gen_random_uuid();
begin
  insert into public.tools (id, agency_id, category, name, kind, url, banner, file_path, file_name, file_size)
    values (nid, public.my_agency(), p_card->>'category', p_card->>'name', p_card->>'kind', nullif(p_card->>'url', ''), nullif(p_card->>'banner', ''),
            nullif(p_card->>'file', ''), nullif(p_card->>'file_name', ''), nullif(p_card->>'file_size', '')::bigint);
  if coalesce(p_mode, 'cat') <> 'cat' or coalesce(p_pass, 'cat') <> 'cat' then
    perform public.tools_access_set(nid, null, coalesce(p_mode, 'cat'), p_people, coalesce(p_pass, 'cat'), p_password);
  end if;
  return nid;
end $$;

-- прежние функции (20261230120000); новое: путь, имя и размер файла там же, где раньше был адрес
drop function if exists public.tools_list();
create or replace function public.tools_list() returns table (id uuid, category text, name text, kind text, created_at timestamptz, url text, banner text, guard boolean, lock text, nolink boolean, file text, file_name text, file_size bigint)
language sql stable security definer set search_path to 'public', 'pg_temp' as $$
  select t.id, t.category, t.name, t.kind, t.created_at, case when not s.guard then t.url end, case when s.lock_id is null then t.banner end, s.guard,
         case when s.lock_id is not null then case when s.by_cat then 'cat' else 'own' end end, case when s.lock_id is null then coalesce(btrim(t.url), '') = '' and t.file_path is null end,
         case when not s.guard then t.file_path end, case when s.lock_id is null then t.file_name end, case when s.lock_id is null then t.file_size end
    from public._tools_see(auth.uid()) s join public.tools t on t.id = s.id
   where not s.hidden and (public.can_view('tools') or public.can_edit('tools') or public._tools_boss(auth.uid()))
   order by t.created_at, t.id $$;

create or replace function public.tools_open(p_id uuid, p_pass text default null) returns jsonb
language plpgsql volatile security definer set search_path to 'public', 'extensions', 'pg_temp' as $$
declare me uuid := auth.uid(); s record; n int; h text; t0 timestamptz; ok jsonb; cell text; v bigint; w bigint;
begin
  if me is null or not (public.can_view('tools') or public.can_edit('tools') or public._tools_boss(me)) then return '{"state":"gone"}'; end if;
  select * into s from public._tools_see(me) x where x.id = p_id;
  if not found or s.hidden then return '{"state":"gone"}'; end if;
  select jsonb_build_object('state', 'ok', 'url', t.url) || case when t.file_path is null then '{}' else jsonb_build_object('file', t.file_path, 'file_name', t.file_name, 'file_size', t.file_size) end into ok from public.tools t where t.id = p_id;
  if s.lock_id is null then return ok; end if;
  if p_pass is null then return jsonb_build_object('state', 'pass', 'by', case when s.by_cat then 'cat' else 'own' end); end if;
  cell := 'public._tools_n_' || (hashtext(me::text || s.lock_id::text) & 63);
  perform pg_advisory_xact_lock(hashtext(cell));                                              -- попытки по одной: параллельный подбор предел не обойдёт
  select count(*), min(x.at) into n, t0 from public._tools_tries x where x.user_id = me and x.access_id = s.lock_id and x.at > now() - interval '10 minutes';
  if n >= 5 then return jsonb_build_object('state', 'wait', 'min', least(10, greatest(1, ceil(extract(epoch from t0 + interval '10 minutes' - now()) / 60)::int))); end if;
  w := floor(extract(epoch from clock_timestamp()) / 600)::bigint * 1000;
  execute 'select last_value from ' || cell into v; v := greatest(v, w) + 1;
  if v - w > 10 then return jsonb_build_object('state', 'wait', 'min', greatest(1, ceil(((w / 1000 + 1) * 600 - extract(epoch from clock_timestamp())) / 60)::int)); end if;
  perform setval(cell::regclass, v);                                                          -- сначала счёт, потом сверка; откат запроса его не вернёт
  insert into public._tools_tries (user_id, access_id, at) values (me, s.lock_id, clock_timestamp());
  select a.hash into h from public.tools_access a where a.id = s.lock_id for share;           -- пароль меняют прямо сейчас — ждём и сверяем с новым
  if octet_length(p_pass) between 1 and 72 and crypt(p_pass, h) = h then
    perform setval(cell::regclass, v - 1);                                                    -- верный пароль попыткой подбора не считаем
    delete from public._tools_tries x where x.user_id = me and x.access_id = s.lock_id;
    insert into public._tools_unlocks (user_id, access_id, until) values (me, s.lock_id, now() + interval '12 hours') on conflict (user_id, access_id) do update set until = excluded.until;
    return ok;
  end if;
  return case when n >= 4 then '{"state":"wait","min":10}'::jsonb else jsonb_build_object('state', 'no', 'left', 4 - n) end;
end $$;

create or replace function public.tools_for(p_user uuid) returns table (name text, kind text, category text, url text, note text)
language sql stable security definer set search_path to 'public', 'pg_temp' as $$
  select t.name, t.kind, t.category, case when not s.guard then t.url end, case when s.lock_id is not null then 'под паролем' when t.file_path is not null then 'файл, открывается и скачивается в кабинете' when s.guard then 'доступ ограничен, адрес только в кабинете' end
    from public._tools_see(p_user) s join public.tools t on t.id = s.id where not s.hidden order by t.created_at, t.id $$;

do $$ declare f text; begin
  foreach f in array array['tool_file_taken(text)', 'tool_files_room()', 'tool_file_path_ok(text)', '_tools_file()', 'tools_add(jsonb, text, uuid[], text, text)', 'tools_list()', 'tools_open(uuid, text)', 'tools_for(uuid)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon, authenticated';
  end loop;
  foreach f in array array['tool_file_taken(text)', 'tool_files_room()', 'tool_file_path_ok(text)', 'tools_add(jsonb, text, uuid[], text, text)', 'tools_list()', 'tools_open(uuid, text)'] loop
    execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
  grant execute on function public.tools_for(uuid) to service_role;
end $$;
notify pgrst, 'reload schema';
commit;

-- ─── Откат: supabase/rollback/20270101120000_tools_files.down.sql ───
