-- «Инструменты»: доступ к категории и к отдельной карточке (просьба владельца 30.12.2026).
--   * Кому видно: всем, только выбранным, всем кроме выбранных, никому из сотрудников. Владелец и директор видят всё всегда и одни меняют доступ.
--   * Пароль: название, тип и категория видны, а адрес и обложка — после верного пароля. Хранится только хэш, наружу не отдаётся.
--   * Доступ карточки важнее доступа категории; чего карточка не задала (вид или пароль), то берёт у категории.
--   * Скрытая и запертая строка таблицы не читается, не правится и не удаляется: ограничительные политики на public.tools.
--     Список для экрана даёт tools_list(), адрес закрытой карточки — tools_open() в момент открытия.
--   * Подбор: 5 неверных паролей за 10 минут на человека и замок. Второй счётчик, на последовательностях, откатом запроса не стереть: 10 попыток
--     за десятиминутку. Открытое помнится 12 часов; новый пароль сбрасывает.
--   * Карточку перенесли из закрытой категории — прежние ограничения остаются на ней самой. Новая категория тоже закрыта: по видимости
--     действуют оба ограничения, а пароль остаётся прежний, от старой категории (пароль у карточки один).
-- Категория — просто текст в строке, поэтому правило привязано к её имени без учёта регистра и лишних пробелов.
-- Повторный запуск не падает.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '60s';

create table if not exists public.tools_access (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  tool_id uuid unique references public.tools(id) on delete cascade,     -- правило карточки
  cat text,                                                              -- или правило категории: имя, приведённое _tools_cat
  category text,                                                         -- имя категории, как его видят люди
  mode text check (mode in ('all', 'only', 'except', 'none')),           -- пусто — как у категории
  people uuid[] not null default '{}',
  pass text not null default 'cat' check (pass in ('cat', 'own', 'off')),-- пароль: как у категории, свой, без пароля
  hash text,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now(),
  check ((tool_id is null) <> (cat is null)),
  check ((pass = 'own') = (hash is not null)),
  check (tool_id is not null or (mode is not null and pass <> 'cat'))
);
create unique index if not exists tools_access_cat on public.tools_access (agency_id, cat) where tool_id is null;
create table if not exists public._tools_unlocks (                       -- кто и до какого часа открыл замок
  user_id uuid not null references public.profiles(id) on delete cascade,
  access_id uuid not null references public.tools_access(id) on delete cascade,
  until timestamptz not null,
  primary key (user_id, access_id)
);
create table if not exists public._tools_tries (                         -- неверные пароли; самого пароля здесь нет
  user_id uuid not null references public.profiles(id) on delete cascade,
  access_id uuid not null references public.tools_access(id) on delete cascade,
  at timestamptz not null default now()
);
create index if not exists _tools_tries_key on public._tools_tries (user_id, access_id, at);
create index if not exists _tools_tries_acc on public._tools_tries (access_id);
create index if not exists _tools_unlocks_acc on public._tools_unlocks (access_id);
-- запрос, упавший уже после функции, откатывает её записи, а ответ показывает. Последовательности не откатываются: на каждую пару
-- «человек, замок» — своя ячейка из 64. В ней номер десятиминутки × 1000 + сколько паролей в ней проверили
do $$ begin for i in 0..63 loop
  execute format('create sequence if not exists public._tools_n_%s minvalue 0 start 0', i);
  execute format('revoke all on sequence public._tools_n_%s from public, anon, authenticated', i);
end loop; end $$;
-- политик нет: читают и пишут только функции ниже
alter table public.tools_access enable row level security;
alter table public._tools_unlocks enable row level security;
alter table public._tools_tries enable row level security;
revoke all on public.tools_access, public._tools_unlocks, public._tools_tries from public, anon, authenticated;
drop trigger if exists agency_frozen_guard on public.tools_access;
create trigger agency_frozen_guard before insert or update or delete on public.tools_access for each statement execute function public.agency_frozen_guard();

-- имя категории для сравнения: невидимые знаки убираем, любые пробелы (и неразрывные) — один обычный. То же делает tlKey в кабинете
create or replace function public._tools_cat(p text) returns text language sql immutable as $$
  select pg_catalog.lower(pg_catalog.btrim(pg_catalog.regexp_replace(pg_catalog.regexp_replace(normalize(coalesce(p, ''), NFC), '[\u00AD\u034F\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2069\u3164\uFE0F\uFEFF]', '', 'g'), '[\s\u00A0\u1680\u2000-\u200A\u202F\u205F\u3000]+', ' ', 'g'))) $$;     -- без set search_path: иначе не встраивается в запрос

create or replace function public._tools_boss(p_user uuid) returns boolean language sql stable security definer set search_path to 'public', 'pg_temp' as $$
  select coalesce((select p.archived_at is null and p.agency_id is not null and (p.role::text = 'agency_owner' or (p.role::text = 'member' and coalesce(p.is_director, false)))
                     from public.profiles p where p.id = p_user), false) $$;

-- карточки агентства глазами человека: скрыта ли, какой замок ещё закрыт, ограничена ли вообще
create or replace function public._tools_see(p_user uuid) returns table (id uuid, hidden boolean, lock_id uuid, by_cat boolean, guard boolean)
language sql stable security definer set search_path to 'public', 'pg_temp' as $$
  with me as materialized (select p.id, p.agency_id, public._tools_boss(p.id) as boss from public.profiles p where p.id = p_user and p.archived_at is null),
  e as (
    select t.id, me.id as who, me.boss, coalesce(o.mode, c.mode, 'all') as mode, case when o.mode is not null then o.people else coalesce(c.people, '{}') end as people,
           case when coalesce(o.pass, 'cat') = 'cat' then case when c.pass = 'own' then c.id end when o.pass = 'own' then o.id end as lock,
           coalesce(o.pass, 'cat') = 'cat' as by_cat
      from me join public.tools t on t.agency_id = me.agency_id
      left join public.tools_access o on o.tool_id = t.id
      left join public.tools_access c on c.agency_id = t.agency_id and c.tool_id is null and c.cat = public._tools_cat(t.category))
  select e.id,
         not e.boss and case e.mode when 'none' then true when 'only' then e.who <> all (e.people) when 'except' then e.who = any (e.people) else false end,
         case when not e.boss and not exists (select 1 from public._tools_unlocks u where u.user_id = e.who and u.access_id = e.lock and u.until > now()) then e.lock end,
         e.by_cat, e.mode <> 'all' or e.lock is not null
    from e $$;

-- номера карточек, которые человеку открыты: их и так отдаёт таблица, поэтому функция ничего лишнего не выдаёт
create or replace function public.tools_open_ids() returns setof uuid language sql stable security definer set search_path to 'public', 'pg_temp' as $$
  select s.id from public._tools_see(auth.uid()) s where not s.hidden and s.lock_id is null and (public.can_view('tools') or public.can_edit('tools')) $$;

drop policy if exists tools_access_read on public.tools;
create policy tools_access_read on public.tools as restrictive for select to authenticated
  using ((select public.is_super()) or id in (select public.tools_open_ids()));
drop policy if exists tools_access_edit on public.tools;
create policy tools_access_edit on public.tools as restrictive for update to authenticated
  using ((select public.is_super()) or id in (select public.tools_open_ids())) with check (true);
drop policy if exists tools_access_drop on public.tools;
create policy tools_access_drop on public.tools as restrictive for delete to authenticated
  using ((select public.is_super()) or id in (select public.tools_open_ids()));

-- в старых сообщениях коллегам у карточки, скрытой от одного из двоих, вместо названия стоит «Инструмент»: иначе его читали бы оттуда.
-- Открыли снова — возвращается нынешнее название. Видимость считаем один раз на человека, а не на каждое сообщение
create or replace function public._tools_scrub(p_agency uuid) returns void language sql volatile security definer set search_path to 'public', 'pg_temp' as $$
  with m as materialized (select m.id, m.from_id, m.to_id, m.place->>'t' as t, o.id as tool, left(o.name, 200) as name
                            from public.staff_messages m join public.tools o on o.agency_id = p_agency and o.id::text = m.place->>'id'
                           where m.agency_id = p_agency and m.place->>'k' = 'tool'),
  h as materialized (select w.x, s.id, s.hidden from (select from_id as x from m union select to_id from m) w cross join lateral public._tools_see(w.x) s where s.hidden or s.guard),
  -- уволенный глазами _tools_see не видит ничего: пока на карточке есть ограничение, название в его переписке закрыто
  n as (select m.id, m.t, case when exists (select 1 from h where h.id = m.tool and h.hidden and h.x in (m.from_id, m.to_id))
                                     or (exists (select 1 from h where h.id = m.tool) and exists (select 1 from public.profiles p where p.id in (m.from_id, m.to_id) and p.archived_at is not null)) then 'Инструмент' when m.t = 'Инструмент' then m.name else m.t end as t2 from m)
  update public.staff_messages x set place = jsonb_set(x.place, '{t}', to_jsonb(n.t2)) from n where x.id = n.id and n.t is distinct from n.t2 $$;

-- карточка ушла из закрытой категории: то, что она брала у категории, остаётся на ней. Новая категория тоже закрыта: кому видно —
-- действуют оба ограничения; пароль — прежний, старой категории, а не новой (кабинет говорит об этом владельцу)
create or replace function public._tools_moved() returns trigger language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare a public.tools_access; b public.tools_access; o public.tools_access; m text; p uuid[]; need_m boolean; need_p boolean; nid uuid;
begin
  if new.agency_id is null or (old.agency_id = new.agency_id and public._tools_cat(old.category) = public._tools_cat(new.category)) then return null; end if;
  select * into a from public.tools_access x where x.agency_id = old.agency_id and x.tool_id is null and x.cat = public._tools_cat(old.category) for share;
  select * into b from public.tools_access x where x.agency_id = new.agency_id and x.tool_id is null and x.cat = public._tools_cat(new.category);
  if a.id is null and b.id is null then return null; end if;
  if a.id is not null then
    select * into o from public.tools_access x where x.tool_id = new.id;
    need_m := o.mode is null and a.mode <> 'all'; need_p := coalesce(o.pass, 'cat') = 'cat' and a.pass = 'own';
    if need_m then
      m := a.mode; p := a.people;
      if 'none' in (m, b.mode) then m := 'none'; p := '{}';
      elsif b.mode = 'only' then
        p := array(select x from unnest(b.people) x where (x = any (p)) = (m = 'only')); m := 'only';
      elsif b.mode = 'except' then
        p := case when m = 'only' then array(select x from unnest(p) x where x <> all (b.people)) else array(select distinct x from unnest(p || b.people) x) end;
      end if;
    end if;
    if need_m or need_p then
      insert into public.tools_access as z (agency_id, tool_id, mode, people, pass, hash, updated_by)
        values (new.agency_id, new.id, case when need_m then m else o.mode end, coalesce(case when need_m then p else o.people end, '{}'),
                case when need_p then 'own' else coalesce(o.pass, 'cat') end, case when need_p then a.hash else o.hash end, a.updated_by)
        on conflict (tool_id) do update set mode = excluded.mode, people = excluded.people, pass = excluded.pass, hash = excluded.hash, updated_at = now()
        returning z.id into nid;
      if need_p then insert into public._tools_unlocks (user_id, access_id, until) select u.user_id, nid, u.until from public._tools_unlocks u where u.access_id = a.id on conflict do nothing; end if;
    end if;
  end if;
  perform public._tools_scrub(new.agency_id);
  return null;
end $$;
drop trigger if exists tools_access_moved on public.tools;
create trigger tools_access_moved after update of category, agency_id on public.tools for each row
  when (old.category is distinct from new.category or old.agency_id is distinct from new.agency_id) execute function public._tools_moved();

-- список для экрана. Адрес есть только у карточек без ограничений; у запертой нет и обложки
create or replace function public.tools_list() returns table (id uuid, category text, name text, kind text, created_at timestamptz, url text, banner text, guard boolean, lock text, nolink boolean)
language sql stable security definer set search_path to 'public', 'pg_temp' as $$
  select t.id, t.category, t.name, t.kind, t.created_at, case when not s.guard then t.url end, case when s.lock_id is null then t.banner end, s.guard,
         case when s.lock_id is not null then case when s.by_cat then 'cat' else 'own' end end, case when s.lock_id is null then coalesce(btrim(t.url), '') = '' end
    from public._tools_see(auth.uid()) s join public.tools t on t.id = s.id
   where not s.hidden and (public.can_view('tools') or public.can_edit('tools') or public._tools_boss(auth.uid()))
   order by t.created_at, t.id $$;

-- открыть карточку: адрес или вопрос о пароле. О скрытой отвечаем как о несуществующей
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

-- правила для владельца и директора. Есть ли пароль — да или нет; хэша здесь нет
create or replace function public.tools_access_list() returns table (tool_id uuid, category text, mode text, people uuid[], pass text)
language sql stable security definer set search_path to 'public', 'pg_temp' as $$
  select a.tool_id, a.category, a.mode, a.people, a.pass from public.tools_access a
   where public._tools_boss(auth.uid()) and a.agency_id = public.my_agency() order by a.updated_at $$;

-- p_mode: all, only, except, none; у карточки ещё cat — как у категории. p_pass: keep, set, off; у карточки ещё cat
create or replace function public.tools_access_set(p_tool uuid, p_category text, p_mode text, p_people uuid[] default '{}', p_pass text default 'keep', p_password text default null) returns void
language plpgsql volatile security definer set search_path to 'public', 'extensions', 'pg_temp' as $$
declare me uuid := auth.uid(); ag uuid := public.my_agency(); r public.tools_access; m text := nullif(p_mode, 'cat'); w uuid[] := '{}'; k text; h text; nid uuid; c text := public._tools_cat(p_category);
begin
  if not public._tools_boss(me) then raise exception 'tools_access_denied' using errcode = '42501'; end if;
  if coalesce(p_mode, '') not in ('all', 'only', 'except', 'none', 'cat') or coalesce(p_pass, '') not in ('keep', 'set', 'off', 'cat') or (p_tool is null and 'cat' in (p_mode, p_pass)) then
    raise exception 'tools_access_bad' using errcode = '22023'; end if;
  if p_tool is not null and not exists (select 1 from public.tools t where t.id = p_tool and t.agency_id = ag) then raise exception 'tool_not_found' using errcode = 'P0002'; end if;
  if m in ('only', 'except') then
    w := array(select p.id from public.profiles p where p.id = any (p_people) and p.agency_id = ag and p.role::text = 'member' order by p.id);
    if cardinality(w) = 0 then raise exception 'tools_access_people' using errcode = '22023'; end if;
  end if;
  if p_pass = 'set' and (char_length(coalesce(p_password, '')) < 6 or octet_length(p_password) > 72) then raise exception 'tools_access_pass' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtext('tools_access:' || ag));
  select * into r from public.tools_access a where a.agency_id = ag and case when p_tool is null then a.tool_id is null and a.cat = c else a.tool_id = p_tool end;
  k := case p_pass when 'keep' then coalesce(r.pass, case when p_tool is null then 'off' else 'cat' end) when 'set' then 'own' else p_pass end;
  h := case when p_pass = 'set' then crypt(p_password, gen_salt('bf', 8)) when k = 'own' then r.hash end;
  if (case when p_tool is null then m = 'all' and k = 'off' else m is null and k = 'cat' end) then
    delete from public.tools_access a where a.id = r.id;                                      -- ограничений не осталось
  elsif r.id is not null then
    update public.tools_access a set mode = m, people = w, pass = k, hash = h, category = case when p_tool is null then btrim(p_category) end, updated_by = me, updated_at = now() where a.id = r.id;
    if p_pass <> 'keep' then delete from public._tools_unlocks u where u.access_id = r.id; delete from public._tools_tries x where x.access_id = r.id; end if;
  else
    insert into public.tools_access (agency_id, tool_id, cat, category, mode, people, pass, hash, updated_by)
      values (ag, p_tool, case when p_tool is null then c end, case when p_tool is null then btrim(coalesce(p_category, '')) end, m, w, k, h, me) returning id into nid;
  end if;
  perform public._tools_scrub(ag);
end $$;

-- для бота в Telegram: он ходит ключом службы мимо политик, поэтому спрашивает список за конкретного человека
create or replace function public.tools_for(p_user uuid) returns table (name text, kind text, category text, url text, note text)
language sql stable security definer set search_path to 'public', 'pg_temp' as $$
  select t.name, t.kind, t.category, case when not s.guard then t.url end, case when s.lock_id is not null then 'под паролем' when s.guard then 'доступ ограничен, адрес только в кабинете' end
    from public._tools_see(p_user) s join public.tools t on t.id = s.id where not s.hidden order by t.created_at, t.id $$;

do $$ declare f text; begin
  foreach f in array array['_tools_cat(text)', '_tools_boss(uuid)', '_tools_see(uuid)', '_tools_scrub(uuid)', '_tools_moved()', 'tools_for(uuid)', 'tools_open_ids()', 'tools_list()', 'tools_open(uuid, text)', 'tools_access_list()', 'tools_access_set(uuid, text, text, uuid[], text, text)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon, authenticated';
  end loop;
  foreach f in array array['tools_open_ids()', 'tools_list()', 'tools_open(uuid, text)', 'tools_access_list()', 'tools_access_set(uuid, text, text, uuid[], text, text)'] loop
    execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
  grant execute on function public.tools_for(uuid) to service_role;
end $$;

-- глобальный поиск (20261230110000) отдавал для инструмента адрес, хотя сам его не показывает: у ограниченной карточки адрес приходит только при открытии
do $$ declare f record; d text; begin
  for f in select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'global_search' and p.prokind = 'f' loop
    d := pg_get_functiondef(f.oid);
    if d ~ 'jsonb_build_object\(''url'', a\.url\)\s+from (public\.)?tools a\M' then
      execute regexp_replace(d, 'jsonb_build_object\(''url'', a\.url\)(\s+from (public\.)?tools a\M)', 'null::jsonb\1');
    elsif d ~ 'a\.url\)' then raise warning 'global_search: адрес инструмента не вырезан, текст функции другой';
    end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;

-- ─── Откат: supabase/rollback/20261230120000_tools_access.down.sql ───
