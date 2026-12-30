-- «Инструменты»: категорию можно переименовать, описать, дать ей картинку и удалить (макет утверждён владельцем 30.12.2026).
--   * Категория по-прежнему текст в строке tools.category. Здесь только описание и картинка, привязанные к имени, приведённому _tools_cat.
--   * Правит тот, кто правит инструменты. Есть в категории хоть одна карточка, скрытая от человека или запертая, — только владелец и директор.
--   * Доступ при этом не открывается: при переименовании правило категории едет вместе с ней, при переносе карточек прежние ограничения
--     остаются на них самих (_tools_moved), и лишь потом правило убирается.
--   * Переименовать в занятое имя нельзя: иначе две категории молча слились бы, а их правила доступа — тоже.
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

-- категории глазами человека. Скрытой целиком в ответе нет; can — можно ли её править
create or replace function public.tools_cats() returns table (cat text, note text, pic text, can boolean)
language sql stable security definer set search_path to 'public', 'pg_temp' as $$
  with me as materialized (select public.my_agency() as ag, public._tools_boss(auth.uid()) as boss, public.can_edit('tools') as edit, public.can_view('tools') as view),
  v as (
    select public._tools_cat(t.category) as cat, bool_or(not s.hidden) as seen, bool_and(not s.hidden and s.lock_id is null) as whole
      from public._tools_see(auth.uid()) s join public.tools t on t.id = s.id group by 1
    union all
    select a.cat, true, true from me join public.tools_access a on a.agency_id = me.ag and a.tool_id is null where me.boss)      -- закрытую пустую видит владелец
  select v.cat, coalesce(max(c.note), ''), max(c.pic), bool_and(me.boss or (me.edit and v.whole))
    from me join v on v.seen left join public.tools_categories c on c.agency_id = me.ag and c.cat = v.cat
   where me.boss or me.edit or me.view group by v.cat $$;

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
        nt text := btrim(regexp_replace(coalesce(p_note, ''), '\s+', ' ', 'g')); pc text := nullif(p_pic, '');
begin
  if nk = '' or char_length(nm) > 60 or char_length(nt) > 160 or not public.img_own_url(pc) then raise exception 'tools_cat_bad' using errcode = '22023'; end if;
  if nk <> k and (exists (select 1 from public.tools t where t.agency_id = ag and public._tools_cat(t.category) = nk)
               or exists (select 1 from public.tools_access a where a.agency_id = ag and a.tool_id is null and a.cat = nk)) then
    raise exception 'tools_cat_taken' using errcode = '23505'; end if;
  -- правило — первым: карточки переезжают туда, где оно уже действует
  update public.tools_access a set cat = nk, category = nm, updated_at = now() where a.agency_id = ag and a.tool_id is null and a.cat = k and (a.cat, a.category) is distinct from (nk, nm);
  update public.tools t set category = nm where t.agency_id = ag and public._tools_cat(t.category) = k and t.category is distinct from nm;
  if nk <> k then delete from public.tools_categories c where c.agency_id = ag and c.cat = nk; end if;    -- описание категории, которой давно нет
  delete from public.tools_categories c where c.agency_id = ag and c.cat = k and (nk <> k or (nt = '' and pc is null));
  if nt <> '' or pc is not null then
    insert into public.tools_categories as c (agency_id, cat, note, pic, updated_by) values (ag, nk, nt, pc, auth.uid())
      on conflict (agency_id, cat) do update set note = excluded.note, pic = excluded.pic, updated_by = excluded.updated_by, updated_at = now();
  end if;
end $$;

-- p_to — куда перенести карточки; пусто — удалить их вместе с категорией. p_count — сколько их человек видел в окне: успели добавить ещё — не удаляем
create or replace function public.tools_cat_del(p_cat text, p_to text, p_count int) returns int
language plpgsql volatile security definer set search_path to 'public', 'pg_temp' set lock_timeout to '4s' as $$
declare k text := public._tools_cat(p_cat); ag uuid := public._tools_cat_mine(k); me uuid := auth.uid(); boss boolean := public._tools_boss(me); nm text; n int;
begin
  select count(*) into n from public.tools t where t.agency_id = ag and public._tools_cat(t.category) = k;
  if n is distinct from p_count then raise exception 'tools_cat_changed'; end if;
  if p_to is not null and n > 0 then
    if public._tools_cat(p_to) = k then raise exception 'tools_cat_bad' using errcode = '22023'; end if;
    select t.category into nm from public.tools t join public._tools_see(me) s on s.id = t.id
     where t.agency_id = ag and not s.hidden and public._tools_cat(t.category) = public._tools_cat(p_to) order by t.created_at, t.id limit 1;
    if nm is null and boss then select a.category into nm from public.tools_access a where a.agency_id = ag and a.tool_id is null and a.cat = public._tools_cat(p_to); end if;
    if nm is null then raise exception 'tools_cat_gone' using errcode = 'P0002'; end if;
    update public.tools t set category = nm where t.agency_id = ag and public._tools_cat(t.category) = k;            -- ограничения категории остаются на карточках: _tools_moved
  else
    delete from public.tools t where t.agency_id = ag and public._tools_cat(t.category) = k;
  end if;
  delete from public.tools_categories c where c.agency_id = ag and c.cat = k;
  -- правило убирает тот, кто им распоряжается; после сотрудника категория с этим именем остаётся закрытой
  if boss then delete from public.tools_access a where a.agency_id = ag and a.tool_id is null and a.cat = k; end if;
  return n;
end $$;

revoke all on function public.tools_cats(), public._tools_cat_mine(text), public.tools_cat_save(text, text, text, text), public.tools_cat_del(text, text, int) from public, anon, authenticated;
grant execute on function public.tools_cats(), public.tools_cat_save(text, text, text, text), public.tools_cat_del(text, text, int) to authenticated;
notify pgrst, 'reload schema';
commit;

-- ─── Откат: supabase/rollback/20261230160000_tools_categories.down.sql ───
