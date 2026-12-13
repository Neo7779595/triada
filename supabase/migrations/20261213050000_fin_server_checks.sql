-- Серверные проверки финансов (аудит 2026-12-13): то, что экран уже не даёт сделать, не должно проходить и
-- в обход экрана — запросом к базе.
--
-- 1. Привязка операции к регулярному платежу (fin_ops.plan_id). План — того же агентства, иначе нарушение
--    (check_violation). Платёж закрывает только подходящий вид операции — как на экране (_finPlanLinkOk):
--      договор клиента (поступление с проектом) — «Оплата клиента», «Аванс»;
--      другое регулярное поступление — ещё «Заём получен», «Вернули наш долг»;
--      регулярный платёж — «Расход», «Платёж по займу».
--    Неподходящий вид (вклад собственника, перевод, сверка, возврат клиенту…) и операция другого проекта, чем
--    у договора, записываются без привязки — как делает форма; отказа нет, чтобы не ломать запись.
--    Записи, привязанные раньше неподходящим видом или к договору другого проекта, отвязываются один раз (fin_ops_plan_unlink(); в боевой
--    базе на 2026-12-13 такая одна — вклад DSG, привязанный к договору MATRAS); что отвязано — остаётся в
--    fin_ops_plan_unlinked (id, plan_id, plan_period), чтобы можно было вернуть.
-- 2. Записанное распределение месяца (fin_months) не переписывают — его отменяют: меняются только note и
--    отмена. Отменяют один раз (повторная отмена ничего не меняет, вернуть отмену — нарушение). Кто закрыл и
--    кто отменил, ставит база. Новое распределение — только по конвертам (v = 2, число): у строки вид
--    owner/account/keep/give, сумма — целое от 0 до 10^15, конверт — этого агентства и того же вида (строка
--    «Совладельцам» без имён — __own/__ownf — только вид owner); база — целое от 0 до 10^15; сумма строк не
--    больше базы, а база — не больше записанной прибыли месяца (rest). Другой формат распределения (прежняя схема) записывает только тот, кому видны совладельцы.
-- 3. Совладельцы. Распределение, где есть выплата совладельцу (строка owner, а у прежней схемы — любое),
--    записывает и отменяет только тот, кому видны совладельцы (can_see_owners: владелец, директор, «Расчёты
--    с владельцами»); операции такого распределения (month_close_id) — тоже. Вклад и изъятие совладельца
--    (owner_in, owner_out, owner_id) — тоже, и совладелец — этого агентства. Иначе отказ (42501).
--    Сама база (без вошедшего пользователя — миграции, расписание, боты на ключе базы) проверку прав не
--    проходит, правила данных — проходит.
-- Чтение долей (fin_months, owner_out) этой миграцией не закрывается — отдельная задача.
-- Порядок триггеров fin_ops: fin_ops_dist_guard_trg → fin_ops_plan_check_trg → fin_ops_touch_trg (по
-- алфавиту); touch меняет только автора и время — проверки видят итоговые агентство, план, вид и месяц.
-- Повторный запуск безопасен. Откат: supabase/rollback/20261213050000_fin_server_checks.down.sql.
begin;
set local lock_timeout = '3s';

-- ─── права на совладельцев ───
create or replace function public.fin_may_owners() returns boolean language sql stable security definer
set search_path to 'public' as $$
  select auth.uid() is null or coalesce((select public.can_see_owners()), false) $$;
revoke all on function public.fin_may_owners() from public, anon;
grant execute on function public.fin_may_owners() to authenticated;

-- распределение по конвертам — версия 2 числом (2 и 2.0 — одно и то же, «2» строкой — нет)
create or replace function public.fin_dist_v2(d jsonb) returns boolean language sql immutable as $$
  select coalesce(jsonb_typeof(d->'v') = 'number' and (d->>'v')::numeric = 2, false) $$;
-- есть ли в распределении доля совладельца: v2 — строка owner; прежняя схема — считаем, что есть
create or replace function public.fin_dist_has_owner(d jsonb) returns boolean language sql immutable as $$
  select case when d is null or d = 'null'::jsonb then false
    when public.fin_dist_v2(d) then jsonb_typeof(d->'rows') = 'array'
      and exists (select 1 from jsonb_array_elements(d->'rows') r where r->>'kind' = 'owner')
    else true end $$;
revoke all on function public.fin_dist_v2(jsonb) from public, anon;
revoke all on function public.fin_dist_has_owner(jsonb) from public, anon;

-- ─── 1. привязка к плану ───
create or replace function public.fin_plan_kind_ok(p_flow text, p_project uuid, p_kind text) returns boolean
language sql immutable as $$
  select case
    when p_flow = 'out' then p_kind in ('expense', 'loan_repay')
    when p_project is not null then p_kind in ('income', 'prepay')
    else p_kind in ('income', 'prepay', 'loan_in', 'lend_in') end $$;
revoke all on function public.fin_plan_kind_ok(text, uuid, text) from public, anon;

create or replace function public.fin_ops_plan_check() returns trigger language plpgsql security definer
set search_path to 'public' as $$
declare p record;
begin
  if new.plan_id is null then return new; end if;
  select flow, project_id, agency_id into p from public.fin_plans where id = new.plan_id;
  if not found or p.agency_id is distinct from new.agency_id then
    raise exception 'Регулярный платёж не найден в этом агентстве' using errcode = '23514';
  end if;
  if not public.fin_plan_kind_ok(p.flow, p.project_id, new.kind)
     or (p.project_id is not null and new.project_id is not null and new.project_id <> p.project_id) then
    new.plan_id := null; new.plan_period := null;   -- этот вид (или другой проект) платёж не закрывает — без привязки
  end if;
  return new;
end $$;
drop trigger if exists fin_ops_plan_check_trg on public.fin_ops;
create trigger fin_ops_plan_check_trg before insert or update of plan_id, plan_period, kind, agency_id, project_id on public.fin_ops
  for each row execute function public.fin_ops_plan_check();

-- Что отвязано разово — на случай, если понадобится вернуть (читает только сама база)
create table if not exists public.fin_ops_plan_unlinked (
  op_id uuid primary key, plan_id uuid, plan_period date, unlinked_at timestamptz not null default now());
alter table public.fin_ops_plan_unlinked enable row level security;
revoke all on public.fin_ops_plan_unlinked from anon, authenticated;

create or replace function public.fin_ops_plan_unlink() returns integer language plpgsql security definer
set search_path to 'public' as $$
declare n integer;
begin
  insert into public.fin_ops_plan_unlinked (op_id, plan_id, plan_period)
    select o.id, o.plan_id, o.plan_period from public.fin_ops o join public.fin_plans p on p.id = o.plan_id
     where not public.fin_plan_kind_ok(p.flow, p.project_id, o.kind)
        or (p.project_id is not null and o.project_id is not null and o.project_id <> p.project_id)
    on conflict (op_id) do nothing;
  update public.fin_ops o set plan_id = null, plan_period = null
    from public.fin_plans p
   where o.plan_id = p.id and (not public.fin_plan_kind_ok(p.flow, p.project_id, o.kind)
        or (p.project_id is not null and o.project_id is not null and o.project_id <> p.project_id));
  get diagnostics n = row_count; return n;
end $$;
revoke all on function public.fin_ops_plan_unlink() from public, anon, authenticated;
select public.fin_ops_plan_unlink();

-- ─── 2, 3. распределение месяца ───
create or replace function public.fin_months_check() returns trigger language plpgsql security definer
set search_path to 'public' as $$
declare d jsonb; r jsonb; s numeric := 0; e record; a numeric; lim constant numeric := 1000000000000000;
begin
  if tg_op = 'UPDATE' then
    if (to_jsonb(new) - 'note' - 'undone_at' - 'undone_by') is distinct from (to_jsonb(old) - 'note' - 'undone_at' - 'undone_by') then
      raise exception 'Записанное распределение не переписывают — его отменяют' using errcode = '23514';
    end if;
    if old.undone_at is not null then
      if new.undone_at is null then
        raise exception 'Отменённое распределение не возвращают — распределите заново' using errcode = '23514';
      end if;
      new.undone_at := old.undone_at; new.undone_by := old.undone_by;   -- повторная отмена ничего не меняет
      return new;
    end if;
    if new.undone_at is not null then
      if public.fin_dist_has_owner(old.distributed) and not public.fin_may_owners() then
        raise exception 'Распределение с долями совладельцев отменяет владелец или директор' using errcode = '42501';
      end if;
      new.undone_by := coalesce(auth.uid(), new.undone_by);
    else
      new.undone_by := old.undone_by;
    end if;
    return new;
  end if;
  new.closed_by := coalesce(auth.uid(), new.closed_by);
  new.undone_at := null; new.undone_by := null;
  d := new.distributed;
  if d is null or d = 'null'::jsonb then return new; end if;   -- без распределения — решают правила доступа
  if not public.fin_dist_v2(d) then
    if not public.fin_may_owners() then
      raise exception 'Распределение прежней схемы записывает владелец или директор' using errcode = '42501';
    end if;
    return new;
  end if;
  if jsonb_typeof(d->'rows') is distinct from 'array' or jsonb_typeof(d->'base') is distinct from 'number'
     or (d->>'base')::numeric < 0 or (d->>'base')::numeric > lim or (d->>'base')::numeric <> trunc((d->>'base')::numeric)
     or new.rest is null or (d->>'base')::numeric > new.rest then   -- делят не больше записанной прибыли месяца
    raise exception 'Распределение без строк или без базы' using errcode = '23514';
  end if;
  for r in select value from jsonb_array_elements(d->'rows') loop
    if coalesce(r->>'kind', '') not in ('owner', 'account', 'keep', 'give') or jsonb_typeof(r->'amount') is distinct from 'number' then
      raise exception 'Строка распределения: вид owner/account/keep/give и сумма числом' using errcode = '23514';
    end if;
    a := (r->>'amount')::numeric;
    if a < 0 or a > lim or a <> trunc(a) then
      raise exception 'Сумма строки распределения — целое от 0' using errcode = '23514';
    end if;
    if coalesce(r->>'env', '') in ('__own', '__ownf') then
      if r->>'kind' <> 'owner' then raise exception 'Общая доля совладельцев — только выплата совладельцам' using errcode = '23514'; end if;
    else
      e := null;
      if coalesce(r->>'env', '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
        select kind, agency_id into e from public.fin_envelopes where id = (r->>'env')::uuid;
      end if;
      if e.kind is null or e.agency_id is distinct from new.agency_id or e.kind is distinct from r->>'kind' then
        raise exception 'Строка распределения — не конверт этого агентства или не его вид' using errcode = '23514';
      end if;
    end if;
    s := s + a;
  end loop;
  if s > (d->>'base')::numeric then
    raise exception 'В конверты распределено больше прибыли месяца' using errcode = '23514';
  end if;
  if public.fin_dist_has_owner(d) and not public.fin_may_owners() then
    raise exception 'Распределяет владелец или директор: в конвертах есть доли совладельцев' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists fin_months_check_trg on public.fin_months;
create trigger fin_months_check_trg before insert or update on public.fin_months
  for each row execute function public.fin_months_check();

-- Деньги совладельцев: операции распределения с их долями, вклады и изъятия — тому, кому видны совладельцы
create or replace function public.fin_ops_dist_guard() returns trigger language plpgsql security definer
set search_path to 'public' as $$
declare may boolean := public.fin_may_owners();
begin
  -- совладелец — этого агентства; сверяем, только когда его указывают (старую запись с исчезнувшим
  -- совладельцем по-прежнему можно отменить); права — раньше, чтобы код ошибки не выдавал, чей это совладелец
  if may and new.owner_id is not null and (tg_op = 'INSERT' or new.owner_id is distinct from old.owner_id)
     and not exists (select 1 from public.fin_owners o where o.id = new.owner_id and o.agency_id = new.agency_id) then
    raise exception 'Совладелец — из другого агентства' using errcode = '23514';
  end if;
  if may then return new; end if;
  if new.kind in ('owner_in', 'owner_out') or new.owner_id is not null
     or (tg_op = 'UPDATE' and (old.kind in ('owner_in', 'owner_out') or old.owner_id is not null)) then
    raise exception 'Вклады и изъятия совладельцев записывает владелец или директор' using errcode = '42501';
  end if;
  if (tg_op = 'UPDATE' and old.month_close_id is not null
        and exists (select 1 from public.fin_months m where m.id = old.month_close_id and public.fin_dist_has_owner(m.distributed)))
     or (new.month_close_id is not null
        and exists (select 1 from public.fin_months m where m.id = new.month_close_id and public.fin_dist_has_owner(m.distributed))) then
    raise exception 'Операции распределения с долями совладельцев меняет владелец или директор' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists fin_ops_dist_guard_trg on public.fin_ops;
create trigger fin_ops_dist_guard_trg before insert or update on public.fin_ops
  for each row execute function public.fin_ops_dist_guard();

commit;
