-- Клавиша проекта (G, затем буква) — одна на всю команду (решение владельца 30.12.2026).
--   * Раньше букву выбирал браузер каждого человека, поэтому у коллег она могла отличаться. Теперь её назначает база.
--   * Выбор прежний: первая свободная буква названия, затем любая свободная из A–Z и 0–9. Всего 36; кончились — клавиши нет.
--   * Проект в архиве букву не занимает. Вернули в работу — получает свободную.
--   * Букву держит проект: переименование и новые проекты её не меняют. С сайта поле не записать — триггер вернёт прежнее.
begin;
alter table public.projects add column if not exists hk_key text;
alter table public.projects drop constraint if exists projects_hk_key_chk;
alter table public.projects add constraint projects_hk_key_chk check (hk_key is null or hk_key ~ '^[A-Z0-9]$');
create unique index if not exists projects_hk_key_uq on public.projects (agency_id, hk_key) where hk_key is not null;

create or replace function public._project_hotkey_pick(p_agency uuid, p_name text, p_except uuid) returns text
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare s text := lower(coalesce(p_name, '')); used text; c text;
begin
  s := replace(replace(replace(replace(replace(replace(s, 'щ', 'sch'), 'ж', 'zh'), 'ч', 'ch'), 'ш', 'sh'), 'ю', 'yu'), 'я', 'ya');
  s := upper(translate(s, 'абвгдеёзийклмнопрстуфхцыэўқғҳ', 'abvgdeeziyklmnoprstufhcyeuqgh'));
  select coalesce(string_agg(hk_key, ''), '') into used from public.projects
    where agency_id = p_agency and hk_key is not null and id is distinct from p_except;
  foreach c in array regexp_split_to_array(regexp_replace(s, '[^A-Z0-9]', '', 'g') || 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789', '') loop
    if c <> '' and position(c in used) = 0 then return c; end if;
  end loop;
  return null;
end $$;
revoke all on function public._project_hotkey_pick(uuid, text, uuid) from public, anon, authenticated;

create or replace function public.trg_project_hotkey() returns trigger
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
begin
  if tg_op = 'UPDATE' and new.agency_id is not distinct from old.agency_id then new.hk_key := old.hk_key; else new.hk_key := null; end if;
  if new.status = 'done' or new.agency_id is null then new.hk_key := null; return new; end if;
  if new.hk_key is null then
    perform pg_advisory_xact_lock(hashtextextended('project_hotkey:' || new.agency_id::text, 0));   -- два проекта сразу не получат одну букву
    new.hk_key := public._project_hotkey_pick(new.agency_id, new.name, new.id);
  end if;
  return new;
end $$;
revoke all on function public.trg_project_hotkey() from public, anon, authenticated;

drop trigger if exists trg_project_hotkey on public.projects;
-- действующим проектам — по порядку создания, пока триггера нет
do $$ declare r record; begin
  for r in select id, agency_id, name from public.projects where status is distinct from 'done' and hk_key is null and agency_id is not null order by created_at, id loop
    update public.projects set hk_key = public._project_hotkey_pick(r.agency_id, r.name, r.id) where id = r.id;
  end loop;
end $$;
create trigger trg_project_hotkey before insert or update on public.projects for each row execute function public.trg_project_hotkey();
commit;
