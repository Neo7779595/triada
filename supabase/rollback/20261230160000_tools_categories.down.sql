-- Откат 20261230160000_tools_categories: описания и картинки категорий стираются. Сами категории, карточки и правила доступа не меняются.
begin;
drop trigger if exists tools_name_free on public.tools;
drop function if exists public.tools_cats(), public.tools_cat_save(text, text, text, text), public.tools_cat_del(text, text, uuid[]), public._tools_cat_mine(text), public._tools_name_free(), public._tools_retire(uuid, text);
drop table if exists public._tools_retired, public.tools_categories;
-- прежние тела из 20261230120000_tools_access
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
notify pgrst, 'reload schema';
commit;
