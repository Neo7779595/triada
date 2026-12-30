-- «Инструменты»: категорию можно переименовать, описать, дать ей картинку и удалить (макет утверждён владельцем 30.12.2026).
--   * Категория по-прежнему текст в строке tools.category. Здесь только описание и картинка, привязанные к имени, приведённому _tools_cat.
--   * Правит тот, кто правит инструменты. Есть в категории хоть одна карточка, скрытая от человека или запертая, — только владелец и директор.
--   * Доступ при этом не открывается: при переименовании правило категории едет вместе с ней, при переносе карточек прежние ограничения
--     остаются на них самих (_tools_moved), и лишь потом правило убирается.
--   * Переименовать в занятое имя нельзя: иначе две категории молча слились бы, а их правила доступа — тоже.
--   * Имя категории, у которой было правило доступа, после переименования и удаления сутки занято: карточка из давно открытой вкладки
--     иначе завела бы под ним новую категорию, открытую всем.
-- Всё одним действием: не вышло что-то одно — не меняется ничего. Повторный запуск не падает.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '60s';

create table if not exists public.tools_categories (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  cat text not null check (cat <> ''),                                    -- имя, приведённое _tools_cat
  note text not null default '' check (char_length(note) <= 160),
  pic text constraint tools_categories_pic_img_own check (public.img_own_url(pic)),
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (agency_id, cat)
);
comment on table public.tools_categories is 'Описание и картинка категории инструментов. Само имя — в tools.category. Читают и пишут только tools_cats, tools_cat_save и tools_cat_del';
alter table public.tools_categories enable row level security;             -- политик нет: скрытую категорию иначе прочли бы отсюда
revoke all on public.tools_categories from public, anon, authenticated;
drop trigger if exists agency_frozen_guard on public.tools_categories;
create trigger agency_frozen_guard before insert or update or delete on public.tools_categories for each statement execute function public.agency_frozen_guard();

-- прежние имена закрытых категорий: сутки под ними карточку не завести
create table if not exists public._tools_retired (
  agency_id uuid not null references public.agencies(id) on delete cascade,
  cat text not null,
  until timestamptz not null default now() + interval '24 hours',
  primary key (agency_id, cat)
);
alter table public._tools_retired enable row level security;
revoke all on public._tools_retired from public, anon, authenticated;

create or replace function public._tools_retire(p_agency uuid, p_cat text) returns void language sql volatile security definer set search_path to 'public', 'pg_temp' as $$
  delete from public._tools_retired x where x.agency_id = p_agency and x.until <= now();
  insert into public._tools_retired (agency_id, cat) values (p_agency, p_cat) on conflict (agency_id, cat) do update set until = excluded.until $$;

create or replace function public._tools_name_free() returns trigger language plpgsql volatile security definer set search_path to 'public', 'pg_temp' as $$
begin
  if (tg_op = 'INSERT' or new.agency_id is distinct from old.agency_id or public._tools_cat(new.category) <> public._tools_cat(old.category))
     and exists (select 1 from public._tools_retired x where x.agency_id = new.agency_id and x.cat = public._tools_cat(new.category) and x.until > now()) then
    raise exception 'tools_cat_gone' using errcode = 'P0002'; end if;
  return new;
end $$;
drop trigger if exists tools_name_free on public.tools;
create trigger tools_name_free before insert or update of category, agency_id on public.tools for each row execute function public._tools_name_free();

-- прежняя _tools_moved (20261230120000); новое: общая правка категории просит не чистить переписку на каждой карточке — чистит один раз сама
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
  if coalesce(current_setting('tools.batch', true), '') <> '1' then perform public._tools_scrub(new.agency_id); end if;
  return null;
end $$;

-- прежняя tools_access_set (20261230120000); новое: правило не заводится для категории, которой уже нет, — иначе закрыли бы пустое имя, а сама
-- категория, только что переименованная, осталась бы открытой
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
  if p_tool is null and r.id is null and not exists (select 1 from public.tools t where t.agency_id = ag and public._tools_cat(t.category) = c) then
    raise exception 'tools_cat_gone' using errcode = 'P0002'; end if;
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

-- категории глазами человека. Скрытой целиком в ответе нет; can — можно ли её править; names — как имя написано в видимых карточках;
-- guard — у категории своё ограничение. Описание и картинку закрытой категории не отдаём, даже если одна карточка в ней открыта отдельно
create or replace function public.tools_cats() returns table (cat text, names text[], note text, pic text, can boolean, guard boolean)
language sql stable security definer set search_path to 'public', 'pg_temp' as $$
  with me as materialized (select auth.uid() as id, public.my_agency() as ag, public._tools_boss(auth.uid()) as boss, public.can_edit('tools') as edit, public.can_view('tools') as view),
  v as (
    select public._tools_cat(t.category) as cat, t.category as name, not s.hidden as seen, not s.hidden and s.lock_id is null as whole
      from public._tools_see(auth.uid()) s join public.tools t on t.id = s.id
    union all
    select a.cat, a.category, true, true from me join public.tools_access a on a.agency_id = me.ag and a.tool_id is null where me.boss),      -- закрытую пустую видит владелец
  g as (select v.cat, array_agg(distinct v.name) filter (where v.seen) as names, bool_and(v.whole) as whole from v group by v.cat having bool_or(v.seen))
  select g.cat, g.names, case when x.shut then '' else coalesce(c.note, '') end, case when x.shut then null else c.pic end, me.boss or (me.edit and g.whole), a.id is not null
    from me join g on true
    left join public.tools_categories c on c.agency_id = me.ag and c.cat = g.cat
    left join public.tools_access a on a.agency_id = me.ag and a.tool_id is null and a.cat = g.cat
    cross join lateral (select not me.boss and a.id is not null and (
      case a.mode when 'none' then true when 'only' then me.id <> all (a.people) when 'except' then me.id = any (a.people) else false end
      or (a.pass = 'own' and not exists (select 1 from public._tools_unlocks u where u.user_id = me.id and u.access_id = a.id and u.until > now()))) as shut) x
   where me.boss or me.edit or me.view $$;

-- общая проверка: своя категория, есть право, внутри нет ничего закрытого от человека. Отдаёт агентство
create or replace function public._tools_cat_mine(p_cat text) returns uuid
language plpgsql volatile security definer set search_path to 'public', 'pg_temp' as $$
declare me uuid := auth.uid(); ag uuid := public.my_agency(); boss boolean := public._tools_boss(me); n int; seen int; bad int;
begin
  if ag is null or not (boss or public.can_edit('tools')) then raise exception 'tools_cat_denied' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtext('tools_access:' || ag));                              -- та же очередь, что у смены доступа
  lock table public.tools in share row exclusive mode;                                         -- карточка, добавленная в эту секунду, не останется в старой категории без правила
  select count(*), count(*) filter (where not s.hidden), count(*) filter (where s.hidden or s.lock_id is not null) into n, seen, bad
    from public.tools t join public._tools_see(me) s on s.id = t.id where t.agency_id = ag and public._tools_cat(t.category) = p_cat;
  if seen = 0 and not (boss and exists (select 1 from public.tools_access a where a.agency_id = ag and a.tool_id is null and a.cat = p_cat)) then
    raise exception 'tools_cat_gone' using errcode = 'P0002'; end if;                          -- о скрытой целиком отвечаем как о несуществующей
  if bad > 0 then raise exception 'tools_cat_denied' using errcode = '42501'; end if;
  return ag;
end $$;

create or replace function public.tools_cat_save(p_cat text, p_name text, p_note text default '', p_pic text default null) returns void
language plpgsql volatile security definer set search_path to 'public', 'pg_temp' set lock_timeout to '4s' as $$
declare k text := public._tools_cat(p_cat); ag uuid := public._tools_cat_mine(k); nm text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g')); nk text := public._tools_cat(p_name);
        nt text := btrim(regexp_replace(coalesce(p_note, ''), '\s+', ' ', 'g')); pc text := nullif(p_pic, ''); ruled boolean;
begin
  if nk = '' or char_length(nm) > 60 or char_length(nt) > 160 or not public.img_own_url(pc) then raise exception 'tools_cat_bad' using errcode = '22023'; end if;
  if nk <> k and (exists (select 1 from public.tools t where t.agency_id = ag and public._tools_cat(t.category) = nk)
               or exists (select 1 from public.tools_access a where a.agency_id = ag and a.tool_id is null and a.cat = nk)) then
    raise exception 'tools_cat_taken' using errcode = '23505'; end if;
  -- правило — первым: карточки переезжают туда, где оно уже действует
  ruled := exists (select 1 from public.tools_access a where a.agency_id = ag and a.tool_id is null and a.cat = k);
  update public.tools_access a set cat = nk, category = nm, updated_at = now() where a.agency_id = ag and a.tool_id is null and a.cat = k and (a.cat, a.category) is distinct from (nk, nm);
  delete from public._tools_retired x where x.agency_id = ag and x.cat = nk;                    -- имя снова занято по праву
  perform set_config('tools.batch', '1', true);
  update public.tools t set category = nm where t.agency_id = ag and public._tools_cat(t.category) = k and t.category is distinct from nm;
  perform set_config('tools.batch', '', true);
  if ruled and nk <> k then perform public._tools_retire(ag, k); perform public._tools_scrub(ag); end if;
  if nk <> k then delete from public.tools_categories c where c.agency_id = ag and c.cat = nk; end if;    -- описание категории, которой давно нет
  delete from public.tools_categories c where c.agency_id = ag and c.cat = k and (nk <> k or (nt = '' and pc is null));
  if nt <> '' or pc is not null then
    insert into public.tools_categories as c (agency_id, cat, note, pic, updated_by) values (ag, nk, nt, pc, auth.uid())
      on conflict (agency_id, cat) do update set note = excluded.note, pic = excluded.pic, updated_by = excluded.updated_by, updated_at = now();
  end if;
end $$;

-- p_to — куда перенести карточки; пусто — удалить их вместе с категорией. p_ids — карточки, которые человек видел в окне: с тех пор что-то
-- добавили, убрали или заменили — не трогаем ничего
create or replace function public.tools_cat_del(p_cat text, p_to text, p_ids uuid[]) returns int
language plpgsql volatile security definer set search_path to 'public', 'pg_temp' set lock_timeout to '4s' as $$
declare k text := public._tools_cat(p_cat); ag uuid := public._tools_cat_mine(k); me uuid := auth.uid(); boss boolean := public._tools_boss(me); nm text; now_ids uuid[]; n int;
begin
  now_ids := array(select t.id from public.tools t where t.agency_id = ag and public._tools_cat(t.category) = k order by t.id); n := cardinality(now_ids);
  if p_ids is null or now_ids <> array(select distinct x from unnest(p_ids) x order by x) then raise exception 'tools_cat_changed'; end if;
  if p_to is not null and n > 0 then
    if public._tools_cat(p_to) = k then raise exception 'tools_cat_bad' using errcode = '22023'; end if;
    select t.category into nm from public.tools t join public._tools_see(me) s on s.id = t.id
     where t.agency_id = ag and not s.hidden and public._tools_cat(t.category) = public._tools_cat(p_to) order by t.created_at, t.id limit 1;
    if nm is null and boss then select a.category into nm from public.tools_access a where a.agency_id = ag and a.tool_id is null and a.cat = public._tools_cat(p_to); end if;
    if nm is null then raise exception 'tools_cat_gone' using errcode = 'P0002'; end if;
    perform set_config('tools.batch', '1', true);
    update public.tools t set category = nm where t.agency_id = ag and public._tools_cat(t.category) = k;            -- ограничения категории остаются на карточках: _tools_moved
    perform set_config('tools.batch', '', true);
    if exists (select 1 from public.tools_access a where a.agency_id = ag and a.tool_id is null and a.cat in (k, public._tools_cat(nm))) then perform public._tools_scrub(ag); end if;
  else
    delete from public.tools t where t.agency_id = ag and public._tools_cat(t.category) = k;
  end if;
  delete from public.tools_categories c where c.agency_id = ag and c.cat = k;
  -- правило убирает тот, кто им распоряжается; после сотрудника категория с этим именем остаётся закрытой
  if boss then delete from public.tools_access a where a.agency_id = ag and a.tool_id is null and a.cat = k; if found then perform public._tools_retire(ag, k); end if; end if;
  return n;
end $$;

revoke all on function public.tools_cats(), public._tools_cat_mine(text), public._tools_retire(uuid, text), public._tools_name_free(), public._tools_moved(), public.tools_cat_save(text, text, text, text), public.tools_cat_del(text, text, uuid[]) from public, anon, authenticated;
grant execute on function public.tools_cats(), public.tools_cat_save(text, text, text, text), public.tools_cat_del(text, text, uuid[]) to authenticated;
notify pgrst, 'reload schema';
commit;

-- ─── Откат: supabase/rollback/20261230160000_tools_categories.down.sql ───
