-- Кто из совладельцев — видит только тот, кому видны совладельцы (аудит 2026-12-13). Раньше любой, кто смотрит
-- финансы, видел, чей это вклад или изъятие (fin_ops.owner_id, а без заведённых совладельцев — имя в
-- counterparty), и сколько получил каждый совладелец по распределению (строки owner и отметки paid в
-- fin_months.distributed).
--
-- Сами операции остаются видны всем, кому открыты финансы: без них не сойдутся остатки счетов. Поэтому
-- суммы изъятий и вкладов видны (без имён) — при разных долях догадаться можно, при одном совладельце —
-- очевидно. Скрывается «кто»:
--   fin_op_owner(op_id, agency_id, owner_id, who) — чей вклад или изъятие: совладелец или имя из поля «Кто».
--     В fin_ops база этого больше не держит: при записи переносит сюда (триггер после fin_ops_dist_guard_trg).
--   fin_month_owner(month_id, agency_id, rows, paid) — строки совладельцев записанного распределения и их
--     отметки «выплачено» (paid: k = env:<конверт>). В распределении вместо них — одна строка «Совладельцам»
--     (env __own, вид owner, общая сумма, split: true) и одна отметка env:__own — как это и видит тот, кому
--     совладельцы не видны (fn2DistRows).
-- Читать — тем, кому видны совладельцы, открыты финансы своего агентства с областью «все» (как и сами
-- распределения: fin_months_read); писать — только база. Кабинет у таких людей подставляет «кто» обратно.
-- Чужой id в записи «кто» не перепишет: новая операция или месяц с уже существующим id — отказ до переноса.
-- Распределение пишется только по конвертам (v = 2) — всеми вошедшими: прежний формат хранил имена и доли в открытую
-- (в боевой базе таких на 2026-12-13 нет, экран прежней схемы из кабинета не вызывается).
-- Записанное раньше переносится один раз (fin_owner_privacy_move); перенос не трогает автора и время правки
-- операций (триггеры fin_ops на время переноса выключены). Повторный запуск безопасен.
-- Откат: supabase/rollback/20261213060000_fin_owner_privacy.down.sql.
begin;
set local lock_timeout = '3s';

create table if not exists public.fin_op_owner (
  op_id uuid primary key references public.fin_ops(id) on delete cascade deferrable initially deferred,
  agency_id uuid not null references public.agencies(id) on delete cascade,
  owner_id uuid, who text);
alter table public.fin_op_owner alter column owner_id drop not null;
alter table public.fin_op_owner add column if not exists who text;
create table if not exists public.fin_month_owner (
  month_id uuid primary key references public.fin_months(id) on delete cascade deferrable initially deferred,
  agency_id uuid not null references public.agencies(id) on delete cascade,
  rows jsonb not null, paid jsonb);
alter table public.fin_month_owner add column if not exists paid jsonb;
alter table public.fin_op_owner enable row level security;
alter table public.fin_month_owner enable row level security;
drop policy if exists fin_op_owner_read on public.fin_op_owner;
create policy fin_op_owner_read on public.fin_op_owner for select to authenticated
  using ((agency_id = (select public.my_agency())) and (select public.can_view('finance')) and (select public.rls_scope_all())
         and (select public.can_see_owners()));
drop policy if exists fin_op_owner_super on public.fin_op_owner;
create policy fin_op_owner_super on public.fin_op_owner for select to authenticated using ((select public.is_super()));
drop policy if exists fin_month_owner_read on public.fin_month_owner;
create policy fin_month_owner_read on public.fin_month_owner for select to authenticated
  using ((agency_id = (select public.my_agency())) and (select public.can_view('finance')) and (select public.rls_scope_all())
         and (select public.can_see_owners()));
drop policy if exists fin_month_owner_super on public.fin_month_owner;
create policy fin_month_owner_super on public.fin_month_owner for select to authenticated using ((select public.is_super()));
revoke all on public.fin_op_owner, public.fin_month_owner from anon, authenticated;
grant select on public.fin_op_owner, public.fin_month_owner to authenticated;

-- ─── операции: «кто» — в fin_op_owner ───
create or replace function public.fin_ops_owner_split() returns trigger language plpgsql security definer
set search_path to 'public' as $$
declare cp text := case when new.kind in ('owner_in', 'owner_out') then nullif(btrim(coalesce(new.counterparty, '')), '') end;
begin
  if tg_op = 'INSERT' then
    if new.owner_id is null and cp is null then return new; end if;
    if exists (select 1 from public.fin_ops where id = new.id) then
      raise exception 'Операция с таким id уже есть' using errcode = '23505';   -- чужой id не перепишет «кто»
    end if;
    insert into public.fin_op_owner (op_id, agency_id, owner_id, who) values (new.id, new.agency_id, new.owner_id, cp)
      on conflict (op_id) do nothing;
  else
    -- перенос в другое агентство запрещают правила доступа (fin_ops_update) — им и отвечать «отказано»
    if new.owner_id is null and cp is null then
      -- вид уже не вклад/изъятие или «Кто» стёрли — «кто» больше нет; иначе (правка без смены «кто») он остаётся
      if new.kind not in ('owner_in', 'owner_out') or new.counterparty is distinct from old.counterparty then
        delete from public.fin_op_owner where op_id = new.id;
      end if;
      return new;
    end if;
    update public.fin_op_owner set owner_id = new.owner_id, who = cp where op_id = new.id and agency_id = new.agency_id;
    if not found then
      insert into public.fin_op_owner (op_id, agency_id, owner_id, who) values (new.id, new.agency_id, new.owner_id, cp)
        on conflict (op_id) do nothing;
    end if;
  end if;
  new.owner_id := null;
  if cp is not null then new.counterparty := null; end if;
  return new;
end $$;
drop trigger if exists fin_ops_owner_split_trg on public.fin_ops;
-- по алфавиту после fin_ops_dist_guard_trg (права и совладелец своего агентства проверены) и до touch
create trigger fin_ops_owner_split_trg before insert or update of owner_id, counterparty, kind, agency_id on public.fin_ops
  for each row execute function public.fin_ops_owner_split();

-- ─── распределения: строки и отметки совладельцев — в fin_month_owner ───
create or replace function public.fin_dist_owner_keys(d jsonb) returns text[] language sql immutable as $$
  select coalesce(array_agg('env:' || (r->>'env')), '{}'::text[]) from jsonb_array_elements(case when jsonb_typeof(d->'rows') = 'array' then d->'rows' else '[]'::jsonb end) r
   where r->>'kind' = 'owner' and coalesce((r->>'split')::boolean, false) = false $$;
revoke all on function public.fin_dist_owner_keys(jsonb) from public, anon;
create or replace function public.fin_dist_owner_strip(d jsonb) returns jsonb language sql immutable as $$
  select case when not public.fin_dist_v2(d) or cardinality(public.fin_dist_owner_keys(d)) = 0 then d
    else jsonb_set(
      case when jsonb_typeof(d->'paid') = 'array' and exists (select 1 from jsonb_array_elements(d->'paid') p where p->>'k' = any (public.fin_dist_owner_keys(d)))
        then jsonb_set(d, '{paid}',
          coalesce((select jsonb_agg(p) from jsonb_array_elements(d->'paid') p where not (p->>'k' = any (public.fin_dist_owner_keys(d)))), '[]'::jsonb)
          || jsonb_build_array(jsonb_build_object('k', 'env:__own',
               'amount', (select coalesce(sum((p->>'amount')::numeric), 0) from jsonb_array_elements(d->'paid') p where p->>'k' = any (public.fin_dist_owner_keys(d))))))
        else d end,
      '{rows}',
      coalesce((select jsonb_agg(r) from jsonb_array_elements(d->'rows') r where r->>'kind' is distinct from 'owner' or coalesce((r->>'split')::boolean, false)), '[]'::jsonb)
      || jsonb_build_array(jsonb_build_object('env', '__own', 'kind', 'owner', 'name', 'Совладельцам', 'split', true,
           'amount', (select coalesce(sum((r->>'amount')::numeric), 0) from jsonb_array_elements(d->'rows') r
                       where r->>'kind' = 'owner' and coalesce((r->>'split')::boolean, false) = false))))
  end $$;
revoke all on function public.fin_dist_owner_strip(jsonb) from public, anon;

-- распределение — только по конвертам (v = 2), отметки paid — {k: текст, amount: целое ≥ 0}
create or replace function public.fin_months_v2_only() returns trigger language plpgsql security definer
set search_path to 'public' as $$
declare d jsonb := new.distributed; p jsonb;
begin
  if d is null or d = 'null'::jsonb then return new; end if;
  if not public.fin_dist_v2(d) and auth.uid() is not null then   -- сама база (миграции, перенос) — не через кабинет
    raise exception 'Распределение записывают только по конвертам' using errcode = '23514';
  end if;
  if d ? 'paid' then
    if jsonb_typeof(d->'paid') is distinct from 'array' then
      raise exception 'Отметки «выплачено» — списком' using errcode = '23514';
    end if;
    for p in select value from jsonb_array_elements(d->'paid') loop
      if jsonb_typeof(p->'k') is distinct from 'string' or jsonb_typeof(p->'amount') is distinct from 'number'
         or (p->>'amount')::numeric < 0 or (p->>'amount')::numeric <> trunc((p->>'amount')::numeric) or (p->>'amount')::numeric > 1000000000000000 then
        raise exception 'Отметка «выплачено»: ключ и сумма — целое от 0' using errcode = '23514';
      end if;
    end loop;
  end if;
  return new;
end $$;
drop trigger if exists fin_months_v2_only_trg on public.fin_months;
-- по алфавиту: fin_months_check_trg → fin_months_owner_split_trg → fin_months_v2_only_trg; суммы paid,
-- которые разбирает перенос совладельцев, проверяются и в нём самом
create trigger fin_months_v2_only_trg before insert on public.fin_months
  for each row execute function public.fin_months_v2_only();

create or replace function public.fin_months_owner_split() returns trigger language plpgsql security definer
set search_path to 'public' as $$
declare own jsonb; pp jsonb;
begin
  if new.distributed is null or not public.fin_dist_v2(new.distributed) or jsonb_typeof(new.distributed->'rows') is distinct from 'array' then
    return new;
  end if;
  -- отметки paid разбираются ниже как числа — кривые отклоняем здесь, а не падаем на приведении типа
  if jsonb_typeof(new.distributed->'paid') = 'array' then
    for pp in select value from jsonb_array_elements(new.distributed->'paid') loop
      if jsonb_typeof(pp->'amount') is distinct from 'number' or (pp->>'amount')::numeric < 0
         or (pp->>'amount')::numeric <> trunc((pp->>'amount')::numeric) or (pp->>'amount')::numeric > 1000000000000000 then
        raise exception 'Отметка «выплачено»: ключ и сумма — целое от 0' using errcode = '23514';
      end if;
    end loop;
  end if;
  select jsonb_agg(r) into own from jsonb_array_elements(new.distributed->'rows') r
   where r->>'kind' = 'owner' and coalesce((r->>'split')::boolean, false) = false;
  if own is null then return new; end if;
  if exists (select 1 from public.fin_months where id = new.id) then
    raise exception 'Месяц с таким id уже есть' using errcode = '23505';   -- чужой id не перепишет строки совладельцев
  end if;
  insert into public.fin_month_owner (month_id, agency_id, rows, paid) values (new.id, new.agency_id, own,
      (select jsonb_agg(p) from jsonb_array_elements(case when jsonb_typeof(new.distributed->'paid') = 'array' then new.distributed->'paid' else '[]'::jsonb end) p
        where p->>'k' = any (public.fin_dist_owner_keys(new.distributed))))
    on conflict (month_id) do nothing;
  new.distributed := public.fin_dist_owner_strip(new.distributed);
  return new;
end $$;
drop trigger if exists fin_months_owner_split_trg on public.fin_months;
-- только при записи: записанное распределение не переписывают
create trigger fin_months_owner_split_trg before insert on public.fin_months
  for each row execute function public.fin_months_owner_split();

-- ─── перенос записанного раньше (один раз; повтор ничего не меняет) ───
create or replace function public.fin_owner_privacy_move() returns integer language plpgsql security definer
set search_path to 'public' as $$
declare n integer; m integer;
begin
  insert into public.fin_op_owner (op_id, agency_id, owner_id, who)
    select id, agency_id, owner_id, case when kind in ('owner_in', 'owner_out') then nullif(btrim(coalesce(counterparty, '')), '') end
      from public.fin_ops
     where owner_id is not null or (kind in ('owner_in', 'owner_out') and nullif(btrim(coalesce(counterparty, '')), '') is not null)
    on conflict (op_id) do nothing;
  alter table public.fin_ops disable trigger user;   -- перенос, а не правка: автор и время правки остаются прежними
  update public.fin_ops set owner_id = null,
         counterparty = case when kind in ('owner_in', 'owner_out') then null else counterparty end
   where owner_id is not null or (kind in ('owner_in', 'owner_out') and nullif(btrim(coalesce(counterparty, '')), '') is not null);
  get diagnostics n = row_count;
  alter table public.fin_ops enable trigger user;
  insert into public.fin_month_owner (month_id, agency_id, rows, paid)
    select x.id, x.agency_id, (select jsonb_agg(r) from jsonb_array_elements(x.distributed->'rows') r
                                where r->>'kind' = 'owner' and coalesce((r->>'split')::boolean, false) = false),
           (select jsonb_agg(p) from jsonb_array_elements(case when jsonb_typeof(x.distributed->'paid') = 'array' then x.distributed->'paid' else '[]'::jsonb end) p
             where p->>'k' = any (public.fin_dist_owner_keys(x.distributed)))
      from public.fin_months x
     where public.fin_dist_v2(x.distributed) and jsonb_typeof(x.distributed->'rows') = 'array'
       and exists (select 1 from jsonb_array_elements(x.distributed->'rows') r where r->>'kind' = 'owner' and coalesce((r->>'split')::boolean, false) = false)
    on conflict (month_id) do nothing;
  alter table public.fin_months disable trigger user;   -- перенос имён, а не правка распределения
  update public.fin_months x set distributed = public.fin_dist_owner_strip(x.distributed)
   where exists (select 1 from public.fin_month_owner o where o.month_id = x.id)
     and x.distributed is distinct from public.fin_dist_owner_strip(x.distributed);
  get diagnostics m = row_count;
  alter table public.fin_months enable trigger user;
  return n + m;
end $$;
revoke all on function public.fin_owner_privacy_move() from public, anon, authenticated;
select public.fin_owner_privacy_move();

commit;
