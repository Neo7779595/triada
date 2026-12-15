-- Планёрка · направления: лимит 50 считает только действующие направления.
-- Убранное направление уходит в архив (у дел привязка остаётся), поэтому архивные строки копятся;
-- раньше они входили в лимит, и через какое-то время новое направление было не добавить,
-- хотя в списке их меньше 50. Удалять строку насовсем через API нельзя: у дел пропала бы привязка
-- (on delete set null) — убирают архивом.
-- Параллельные записи одного агентства проверяются по очереди (блокировка строки агентства).
-- Повторный запуск безопасен: create or replace, revoke. Откат — supabase/rollback/20261215100000_planner_directions_active_limit.down.sql.

create or replace function public.planner_directions_guard() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  -- одна запись направлений агентства за раз: иначе две параллельные вставки обе видят 49 и проходят
  if new.archived_at is null and (tg_op = 'INSERT' or old.archived_at is not null) then
    perform 1 from public.agencies where id = new.agency_id for update;
  end if;
  if tg_op = 'INSERT' and new.archived_at is null
     and (select count(*) from public.planner_directions d where d.agency_id = new.agency_id and d.archived_at is null) >= 50 then
    raise exception 'planner_too_many_directions';
  end if;
  if tg_op = 'UPDATE' and old.archived_at is not null and new.archived_at is null
     and (select count(*) from public.planner_directions d where d.agency_id = new.agency_id and d.archived_at is null) >= 50 then
    raise exception 'planner_too_many_directions';
  end if;
  if tg_op = 'UPDATE' and new.agency_id is distinct from old.agency_id then raise exception 'planner_direction_agency_fixed'; end if;
  return new;
end $$;
revoke all on function public.planner_directions_guard() from public, anon, authenticated;

revoke delete on public.planner_directions from authenticated, anon;
