-- Откат 20270101120000_tools_files. ВНИМАНИЕ: карточки с файлами останутся без файла. Сами файлы остаются в хранилище tool-files:
-- корзину с файлами удаляют в кабинете Supabase, из базы этого сделать нельзя. Сначала вернуть прежний кабинет.
begin;
drop trigger if exists tools_file on public.tools;
drop policy if exists tool_files_insert on storage.objects;
drop policy if exists tool_files_select on storage.objects;
drop policy if exists tool_files_delete on storage.objects;
drop function if exists public.tools_add(jsonb, text, uuid[], text, text), public._tools_file(), public.tool_files_room(), public.tool_file_path_ok(text), public.tool_file_taken(text), public.tools_list();
alter table public.tools drop constraint if exists tools_file_ok;
drop index if exists public.tools_file_one;
alter table public.tools drop column if exists file_path, drop column if exists file_name, drop column if exists file_size;
create or replace function public.tools_list() returns table (id uuid, category text, name text, kind text, created_at timestamptz, url text, banner text, guard boolean, lock text, nolink boolean)
language sql stable security definer set search_path to 'public', 'pg_temp' as $$
  select t.id, t.category, t.name, t.kind, t.created_at, case when not s.guard then t.url end, case when s.lock_id is null then t.banner end, s.guard,
         case when s.lock_id is not null then case when s.by_cat then 'cat' else 'own' end end, case when s.lock_id is null then coalesce(btrim(t.url), '') = '' end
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
  select jsonb_build_object('state', 'ok', 'url', t.url) into ok from public.tools t where t.id = p_id;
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
  select t.name, t.kind, t.category, case when not s.guard then t.url end, case when s.lock_id is not null then 'под паролем' when s.guard then 'доступ ограничен, адрес только в кабинете' end
    from public._tools_see(p_user) s join public.tools t on t.id = s.id where not s.hidden order by t.created_at, t.id $$;
revoke all on function public.tools_list(), public.tools_open(uuid, text), public.tools_for(uuid) from public, anon, authenticated;
grant execute on function public.tools_list(), public.tools_open(uuid, text) to authenticated;
grant execute on function public.tools_for(uuid) to service_role;
notify pgrst, 'reload schema';
commit;
